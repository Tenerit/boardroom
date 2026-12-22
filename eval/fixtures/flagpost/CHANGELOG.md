# Changelog

## 1.4.0
- Added `plans` targeting: limit a flag to some plans.
- A flag the client has no rule for is now on instead of off, so that a typo in a flag name
  no longer hides a finished feature.
- `onError` receives timeouts as well.

## 1.3.0
- Refreshes are spread by up to 20% so that hosts started together drift apart.

## 1.2.1
- Fixed: `percent: 0` let one user in a hundred through.

## 1.2.0
- Added `close()`.

## 1.0.0
- First stable release. In production at two companies since the 0.9 series.
