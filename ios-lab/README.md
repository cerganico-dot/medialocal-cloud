# MediaLocal iOS native WebKit laboratory (25 December 2026)

This isolated prototype uses Apple's built-in WKWebView, not Brave or a Brave Shields SDK. It keeps a native toolbar and an embedded web view within the same app. The bundled local demo and navigation are safe to test offline. A deliberate native button opens the existing MediaLocal site in the same WebKit view, which has not been externally verified on a physical iPhone. The lab does not extract, proxy, download, manipulate ads, bypass platform restrictions or reproduce protected media. The website data store is nonpersistent; navigation accepts HTTPS and bundle-local pages, and blocks arbitrary custom schemes. No remote video is loaded by CI.

## Why WebKit rather than an embedded Brave copy?

- [Apple WKWebView](https://developer.apple.com/documentation/webkit/wkwebview) is the native configurable web renderer for embedding web content. Its normal navigation and inline playback obey platform and site restrictions.
- [BrowserEngineKit](https://developer.apple.com/documentation/BrowserEngineKit) links alternative-engine entitlements to [EU](https://developer.apple.com/support/alternative-browser-engines/) and [Japan](https://developer.apple.com/support/alternative-browser-engines-jp/), not Argentina. For non-browser apps embedding alternative engines Apple requires ownership of the engine. Do not assume Chromium or Brave can simply be shipped into an Argentine iPhone app.
- [Brave iOS development guide](https://github.com/brave/brave-browser/wiki/iOS-Development-Environment) describes compiling BraveCore/Chromium and Swift components, not a general embeddable Shields SDK. [Brave's blocking policy](https://github.com/brave/brave-browser/wiki/Blocking-goals-and-policy) explicitly describes iOS constraints. Our app does not contain Brave's code or content filtering.
- [Apple design guidance](https://developer.apple.com/design/human-interface-guidelines/web-views) recommends WKWebView for presenting website content in an app context and not using it to build a full browser.

## Build and test

On a Mac with Xcode and XcodeGen, from repository root:

```sh
cp demo/medialocal-test.mp4 ios-lab/WebResources/demo.mp4
cd ios-lab
xcodegen generate
xcodebuild -project MediaLocalIOSLab.xcodeproj -scheme MediaLocalIOSLab -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO build
```

The dedicated public GitHub workflow attempts to compile and run the local demo and navigation UITest on a simulator. A simulator product is not a physical-device IPA. Check the workflow result before claiming the test passed.

For a real iPhone, [Apple's account overview](https://developer.apple.com/help/account/basics/about-your-developer-account) distinguishes free Personal Team local development (Mac/Xcode, Apple Account owned by user, Xcode provisioning, IDs/profiles expire after 7 days) from paid Developer Program membership for distribution/TestFlight. No credentials or membership are requested or used here. A native installable app for the user's phone is not yet delivered. No guarantee that arbitrary online videos play, or that any are ad-free.

## Simulator-only privacy capability

The [documented WKContentRuleList API](https://developer.apple.com/documentation/webkit/wkcontentruleliststore) compiles rules that WebKit can enforce in an embedded view. The optional simulator test runs a self-owned HTTP server on the runner loopback address. Its control serves two harmless synthetic SVG markers. Its comparison applies one rule restricted to the local tracker marker. The UI test demands the allowed marker load and blocked marker not load; CI separately verifies the allowed/control/block requests in the fixture's access log. The loopback exception is for the lab only; no third-party filters or YouTube-specific rules are included. This is a capability test, not Brave Shields integration.

[Free public macOS simulator CI run 51846082903](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51846082903), source commit `425ffe54779560283f5529fc63cd95baae6293d1`. Status must be checked before claiming a pass. GitHub's [standard public hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) are free; macOS queue delay is explicitly documented.

## Execution attempt 1 (observed 25 December 2026)

Run [51846082903](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51846082903), job 160287817727, completed with run conclusion failure / job conclusion cancelled. The GitHub API reported no steps (`steps: null`), log retrieval returned 404 BlobNotFound, and artifacts list was empty. This means no compilation or simulator outcome was observable; the exact reason for runner cancellation is not provided. Do not infer a Swift source failure or identify a service-wide outage from these observations. The first attempt used standard free ARM64 macos-15. One bounded alternative attempt uses the independently documented standard free [macos-15-intel label](https://docs.github.com/en/actions/reference/runners/github-hosted-runners). Neither attempt uses a larger/paid runner.

Alternate [run 51848642340](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51848642340), job 160296015980, source commit `1752ee83102bd051a3ab94aae6e5cf822d567538`: standard Intel macOS job reached completed setup/checkout and entered project preparation. No simulator outcome verified as of this checkpoint. This is the only alternative execution attempted. Check its final result and artifact before claiming a native build/test success.


## Final Intel retry result (25 December 2026, 18:41 ART)

[Run 51848642340](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51848642340), job 160296015980, source 1752ee83: setup, project preparation and simulator boot succeeded. Native app compiled/ran in simulator; **testLocalNavigationAndSilentVideo PASS** (100.554 s). **testPrivacyFixtureControlAndRuleList FAILED** (181.545 s; expected control label did not appear, same block-mode label missing; do not assume cause or success). XCTest summary 2 executed, 1 failed. Job cancelled at time limit after tests, artifact 17873303407 contains two log files, not an IPA or installable simulator product. No browser filtering or online playback claim. No additional retry; native browser prototype does not resolve independent playback of all YouTube videos or their advertisements, and iPhone device signing remains unverified.
