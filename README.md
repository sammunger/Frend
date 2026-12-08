# Frend

Frend helps you be the friend you want to be.

A small, private web app for remembering what matters to the people you care about.
Everything is stored on your own device. Use **Your data** in the app to back up or move it.

To install on iPhone: open the site in Safari, tap Share, then Add to Home Screen.

## Tests

Browser tests cover the core flows: adding a friend, logging a catch-up, backup and restore (file and automatic), and opening data saved by older versions of Frend. They run on a phone-sized screen, in light and dark, with the date fixed and the internet switched off.

```
npm install
npx playwright install chromium
npm test
```

They also run on GitHub for every push to main and every pull request. The tests live in `tests/`; saved data from older versions is in `tests/fixtures/`.
