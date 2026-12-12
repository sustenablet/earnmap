import XCTest

final class Flows:XCTestCase {
    func testAccountBlockAndExpensePersistAcrossLaunch() throws {
        let app=XCUIApplication();app.launch()
        let plus=app.buttons["Quick actions"];XCTAssertTrue(plus.waitForExistence(timeout:15));plus.tap()
        app.buttons.containing(.staticText,identifier:"Add expense").firstMatch.tap()
        app.buttons["Add account"].firstMatch.tap()
        app.textFields["Account name"].tap();app.textFields["Account name"].typeText("Test cash")
        let opening=app.textFields["0.00"];opening.tap();opening.typeText("100")
        app.buttons["Save"].firstMatch.tap()
        let label=app.textFields["Expense name"];XCTAssertTrue(label.waitForExistence(timeout:5));label.tap();label.typeText("Coffee")
        let amount=app.textFields["0.00"];amount.tap();amount.typeText("4.25")
        app.buttons["Save"].firstMatch.tap()
        app.tabBars.buttons["Routes"].tap();app.buttons["Log a block"].tap()
        app.textFields["0.00"].tap();app.textFields["0.00"].typeText("28.50")
        app.textFields["1.5"].tap();app.textFields["1.5"].typeText("1.5")
        app.buttons["Save"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["$28.50"].firstMatch.waitForExistence(timeout:8))
        app.buttons["History"].tap();app.buttons["Calendar"].tap()
        XCTAssertTrue(app.buttons["List"].exists)
        app.terminate();app.launch()
        app.tabBars.buttons["Budget"].tap()
        XCTAssertTrue(app.staticTexts["$24.25"].firstMatch.waitForExistence(timeout:10))
        app.tabBars.buttons["Analytics"].tap()
        XCTAssertTrue(app.staticTexts["Net income"].firstMatch.waitForExistence(timeout:10))
    }
}
