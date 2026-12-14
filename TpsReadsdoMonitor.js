class TpsReadsdoMonitor {
	constructor(customConfig = {}) {
		this.config = {
			threshold: 2000,
			cooldownMs: 5000,
			maxAutoClicks: 3,
			eventResetMs: 10 * 60 * 1000,
			canIdMcpNeg: "5120011406",
			canIdMcpPos: "4E20011406",
			targetSelector: "#sendNow",
			...customConfig
		};

		this.state = {
			lastAutoClickTime: 0,
			autoClickCount: 0,
			isEventLocked: false,
			lockTimestamp: 0
		};

		this.rawXhrOpen = null;
	}

	triggerAction() {
		const button = document.querySelector(this.config.targetSelector);
		if (button && !button.disabled) {
			button.click();
			return true;
		}
		console.warn(`[監控略過] 找不到 ${this.config.targetSelector} 或按鈕停用中`);
		return false;
	}

	extractValues(responseText) {
		try {
			const dataList = JSON.parse(responseText);
			if (!Array.isArray(dataList)) return {};

			const valueMap = new Map(dataList.map(item => [item.CAN, Number(item.VAL)]));
			return {
				mcpNeg: valueMap.get(this.config.canIdMcpNeg),
				mcpPos: valueMap.get(this.config.canIdMcpPos)
			};
		} catch (error) {
			console.error("[JSON 解析失敗]", error);
			return {};
		}
	}

	resetState() {
		this.state.autoClickCount = 0;
		this.state.isEventLocked = false;
		this.state.lockTimestamp = 0;
	}

	evaluate({ mcpNeg, mcpPos }, now = Date.now()) {
		if (mcpNeg === undefined || mcpPos === undefined || Number.isNaN(mcpNeg) || Number.isNaN(mcpPos)) {
			return;
		}

		const timeStr = new Date(now).toLocaleTimeString("sv");
		const isTriggered = mcpNeg < this.config.threshold && mcpPos < this.config.threshold;

		if (this.state.isEventLocked) {
			if (!isTriggered) {
				console.log(`[恢復正常 ${timeStr}] 數值已達標，提前解除鎖定`);
				this.resetState();
				return;
			}
			if (now - this.state.lockTimestamp >= this.config.eventResetMs) {
				console.warn(`[冷卻結束 ${timeStr}] 啟動新一輪自動補點`);
				this.resetState();
			} else {
				return;
			}
		}

		if (isTriggered) {
			if (now - this.state.lastAutoClickTime < this.config.cooldownMs) {
				return;
			}
			if (this.triggerAction()) {
				this.state.lastAutoClickTime = now;
				this.state.autoClickCount += 1;
				console.log(`[點擊成功 ${timeStr}] 第 ${this.state.autoClickCount}/${this.config.maxAutoClicks} 次`);

				if (this.state.autoClickCount >= this.config.maxAutoClicks) {
					this.state.isEventLocked = true;
					this.state.lockTimestamp = now;
					console.warn(`[達上限鎖定 ${timeStr}] 進入長冷卻休息期`);
				}
			}
		} else if (this.state.autoClickCount > 0) {
			console.log(`[數值達標 ${timeStr}] 重設計數器`);
			this.resetState();
		}
	}

	start() {
		if (this.rawXhrOpen) return;
		this.rawXhrOpen = XMLHttpRequest.prototype.open;
		const self = this;

		XMLHttpRequest.prototype.open = function (method, url, ...rest) {
			if (String(url).includes("readsdo?")) {
				this.addEventListener("load", function () {
					if (this.status === 200) {
						const data = self.extractValues(this.responseText);
						self.evaluate(data);
					}
				});
			}
			return self.rawXhrOpen.apply(this, [method, url, ...rest]);
		};
	}

	stop() {
		if (this.rawXhrOpen) {
			XMLHttpRequest.prototype.open = this.rawXhrOpen;
			this.rawXhrOpen = null;
		}
	}
}

window._tpsMonitor?.stop();
window._tpsMonitor = new TpsReadsdoMonitor();
window._tpsMonitor.start();