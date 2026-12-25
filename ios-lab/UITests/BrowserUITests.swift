import XCTest

final class BrowserUITests: XCTestCase {
    func testLocalNavigationAndSilentVideo() throws {
        let app = XCUIApplication()
        app.launch()
        let start = app.webViews.buttons["Iniciar demo"]
        XCTAssertTrue(start.waitForExistence(timeout: 25), app.debugDescription)
        XCTAssertTrue(app.buttons["browser-home"].exists)
        XCTAssertTrue(app.buttons["browser-live"].exists)
        start.tap()
        XCTAssertTrue(app.webViews.staticTexts["Demo OK"].waitForExistence(timeout: 20), app.debugDescription)
        let next = app.webViews.links["Abrir página local"]
        XCTAssertTrue(next.waitForExistence(timeout: 10))
        next.tap()
        XCTAssertTrue(app.webViews.staticTexts["Página local abierta"].waitForExistence(timeout: 15), app.debugDescription)
        let back = app.buttons["browser-back"]
        XCTAssertTrue(back.waitForExistence(timeout: 5))
        XCTAssertTrue(back.isEnabled)
        back.tap()
        XCTAssertTrue(start.waitForExistence(timeout: 15), app.debugDescription)
    }
    func testPrivacyFixtureControlAndRuleList() throws {
        let app = XCUIApplication()
        app.launchArguments = ["--privacy-control"]
        app.launch()
        XCTAssertTrue(app.webViews.staticTexts["Privacidad: permitido y marcador cargaron"].waitForExistence(timeout: 30), app.debugDescription)
        app.terminate()
        app.launchArguments = ["--privacy-smoke"]
        app.launch()
        XCTAssertTrue(app.webViews.staticTexts["Privacidad: permitido sí, marcador bloqueado"].waitForExistence(timeout: 30), app.debugDescription)
    }
}
