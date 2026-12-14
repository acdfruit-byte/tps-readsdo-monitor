function runBoundaryTests(MonitorClass) {
	let passedCount = 0;
	let failedCount = 0;

	function assertEqual(testName, actual, expected) {
		if (actual === expected) {
			passedCount += 1;
			console.log(`[PASS] ${testName}`);
		} else {
			failedCount += 1;
			console.error(`[FAIL] ${testName} | 預期: ${expected}, 實際: ${actual}`);
		}
	}

	const monitor = new MonitorClass();
	let mockClicks = 0;
	monitor.triggerAction = () => {
		mockClicks += 1;
		return true;
	};

	const errJson = '[{"CAN":"5120011406","VAL":"ERR"},{"CAN":"4E20011406","VAL":"1500"}]';
	const parsedErr = monitor.extractValues(errJson);
	monitor.evaluate(parsedErr, 1000);
	assertEqual("TC-01: 遇到 ERR 異常字串不觸發點擊", mockClicks, 0);

	monitor.evaluate({ mcpNeg: 2000, mcpPos: 2000 }, 2000);
	assertEqual("TC-02: 兩者剛好等於 2000 門檻不觸發點擊", mockClicks, 0);

	monitor.evaluate({ mcpNeg: 1999, mcpPos: 2000 }, 3000);
	assertEqual("TC-03: 僅單邊小於 2000 不觸發點擊", mockClicks, 0);

	monitor.evaluate({ mcpNeg: 1999, mcpPos: 1999 }, 10000);
	assertEqual("TC-04: 雙邊皆小於 2000 觸發第 1 次點擊", mockClicks, 1);
	assertEqual("TC-04: 狀態計數器更新為 1", monitor.state.autoClickCount, 1);

	monitor.evaluate({ mcpNeg: 1800, mcpPos: 1800 }, 14999);
	assertEqual("TC-05A: 距離上次點擊 4999ms 仍在冷卻期內", mockClicks, 1);

	monitor.evaluate({ mcpNeg: 1800, mcpPos: 1800 }, 15000);
	assertEqual("TC-05B: 距離上次點擊滿 5000ms 觸發第 2 次點擊", mockClicks, 2);

	monitor.evaluate({ mcpNeg: 1800, mcpPos: 1800 }, 20000);
	assertEqual("TC-06A: 滿 5000ms 觸發第 3 次點擊並達上限", mockClicks, 3);
	assertEqual("TC-06A: 觸發 3 次後進入長休息鎖定狀態", monitor.state.isEventLocked, true);

	monitor.evaluate({ mcpNeg: 1800, mcpPos: 1800 }, 30000);
	assertEqual("TC-06B: 鎖定期間即使超過 5 秒短冷卻仍不點擊", mockClicks, 3);

	monitor.evaluate({ mcpNeg: 1800, mcpPos: 1800 }, 619999);
	assertEqual("TC-07A: 距離鎖定時間 599999ms 仍維持鎖定", mockClicks, 3);
	assertEqual("TC-07A: 鎖定旗標仍為 true", monitor.state.isEventLocked, true);

	monitor.evaluate({ mcpNeg: 1800, mcpPos: 1800 }, 620000);
	assertEqual("TC-07B: 滿 600000ms 自動解鎖並執行新一輪第 1 次點擊", mockClicks, 4);
	assertEqual("TC-07B: 新一輪計數器重置並累計為 1", monitor.state.autoClickCount, 1);
	assertEqual("TC-07B: 鎖定旗標已解除為 false", monitor.state.isEventLocked, false);

	monitor.evaluate({ mcpNeg: 1800, mcpPos: 1800 }, 625000);
	monitor.evaluate({ mcpNeg: 1800, mcpPos: 1800 }, 630000);
	assertEqual("TC-07C-前置: 新一輪集滿 3 次再次進入鎖定", monitor.state.isEventLocked, true);

	monitor.evaluate({ mcpNeg: 2000, mcpPos: 2000 }, 631000);
	assertEqual("TC-07C: 鎖定期間數值恢復達標，提早解除鎖定", monitor.state.isEventLocked, false);
	assertEqual("TC-07C: 計數器同步歸零", monitor.state.autoClickCount, 0);

	console.log(`=== 邊界測試完成：通過 ${passedCount} 項，失敗 ${failedCount} 項 ===`);
}

runBoundaryTests(TpsReadsdoMonitor);