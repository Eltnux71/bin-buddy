# Bin Buddy

A simple Android application built with React Native and Expo that displays upcoming bin collection dates for a property in North Northamptonshire.

The app retrieves live collection information from the North Northamptonshire Council collection service and presents it in a clean mobile-friendly interface.

## Features

- Live bin collection data from North Northamptonshire Council
- Highlights the next collection
- Recycling and refuse identification
- Days remaining countdown
- Dark mode friendly interface
- A local reminder at 19:00 the day before the next collection, identifying recycling or refuse
- Weekly best-effort background refresh of collection dates and the next reminder
- Android home-screen widget showing the next collection
- Local notification support
- Android support via Expo

## Screenshots

_To be added_

## Technology Stack

- React Native
- Expo
- TypeScript
- North Northamptonshire Council API

## Project Structure

```text
index.ts              Registers the Android widget handler
src/
├── app/
│   └── index.tsx      Main application screen
├── components/        Collection cards and shared UI
├── constants/         Shared constants
├── hooks/             Shared React hooks
├── services/          Council API and notification services
├── types/             Collection data types
├── utils/             Collection and date helpers
└── widgets/           Android home-screen widget
assets/
README.md
app.json
```

## Running Locally

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npx expo start
```

Open using:

- Expo Go (Android)
- Android Emulator
- Web Browser

The Android home-screen widget requires an Android build that includes the widget's native code; it is not available in Expo Go. Build and install the APK, then add **Bin Buddy** from your launcher's widget picker.

The widget requests a data refresh every seven days. Android may delay this update, and the interval is not anchored to Wednesday. Adding the widget triggers an initial refresh. Opening the app or returning the app to the foreground refreshes the app and explicitly requests an update of installed Bin Buddy widgets.

The widget picker provides Small, Medium, and Large Bin Buddy options. Existing Large widgets keep working under the existing provider.

The app refreshes collection data when opened if no cached schedule exists or at least seven days have passed since its last successful refresh. It also registers a weekly background refresh, but Android and iOS control when that work runs and may delay or skip it. The app schedules a reminder only for the next collection; if a background refresh does not run after that reminder, the next reminder may not be scheduled until the app is opened. Background refresh should be verified in a development or production build on a physical device; it is not reliably exercised in Expo Go or an iOS simulator.

## Building APK

```bash
npx eas-cli@latest build --platform android --profile preview
```

## Current Status

### Version 1.2.0

- ✅ Council API integration
- ✅ Hero card showing next collection
- ✅ Collection countdown
- ✅ Dark UI theme
- ✅ Upcoming collection list
- ✅ Dynamic 30 day collection window
- ✅ Collection reminder notifications
- ⚠️ Android home-screen widget implemented; data loading still needs device verification

## Future Features

### Light and Dark Theme Support

Automatically switch between light and dark mode using the device system settings.

### Pull to Refresh

Allow the collection schedule to be refreshed manually.

### Multiple Properties

Support multiple UPRNs and switching between addresses.

### Collection History

View previously completed collections.

## Version History

### v1.2.0

- Added the Android home-screen widget with a weekly refresh interval
- Refactored collection cards into reusable components

### v1.1.0

- Added collection reminder notifications
- Added automatic 30-day collection lookup window
- Improved notification handling

### v1.0.0

- Initial release
- Collection dashboard
- Hero card
- Days remaining countdown
- Council API integration

## Author

Elton Peake

## License

Personal project.