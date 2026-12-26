// An action opens a dedicated extension tab. A browser action popup may close
// when the OAuth window gains focus, so never run the test in a popup.
chrome.action.onClicked.addListener(()=>{
 chrome.tabs.create({url:chrome.runtime.getURL("fixture.html")}).catch(()=>{});
});
