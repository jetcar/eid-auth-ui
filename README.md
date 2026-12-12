# Estonian eID Authentication UI

React-based user interface for Estonian eID authentication (ID-Card, Mobile-ID, Smart-ID).

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in your browser.

The page will reload when you make changes.\
You may also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: this is a one-way operation. Once you `eject`, you can't go back!**

If you aren't satisfied with the build tool and configuration choices, you can `eject` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (webpack, Babel, ESLint, etc) right into your project so you have full control over them. All of the commands except `eject` will still work, but they will point to the copied scripts so you can tweak them. At this point you're on your own.

You don't have to ever use `eject`. The curated feature set is suitable for small and middle deployments, and you shouldn't feel obligated to use this feature. However we understand that this tool wouldn't be useful if you couldn't customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).

### Code Splitting

This section has moved here: [https://facebook.github.io/create-react-app/docs/code-splitting](https://facebook.github.io/create-react-app/docs/code-splitting)

### Analyzing the Bundle Size

This section has moved here: [https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size](https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size)

### Making a Progressive Web App

This section has moved here: [https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app](https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app)

### Advanced Configuration

This section has moved here: [https://facebook.github.io/create-react-app/docs/advanced-configuration](https://facebook.github.io/create-react-app/docs/advanced-configuration)

### Deployment

This section has moved here: [https://facebook.github.io/create-react-app/docs/deployment](https://facebook.github.io/create-react-app/docs/deployment)

### `npm run build` fails to minify

This section has moved here: [https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify](https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify)

# Frontend

This is the React frontend for the OIDC authentication system.

## Features

- Tabbed login UI for IdCard, Mobile-ID, and Smart-ID
- Communicates with backend via REST API
- Polling for authentication status
- State synchronization between tabs
- Uses `@web-eid/web-eid-library` for eID authentication

## Structure

- `src/App.js` - Main app and tab logic
- `src/controls/` - Tab components for each authentication method
- `src/api.js` - API utility for backend communication
- `src/utils/` - Utility functions (OIDC param helpers, etc.)

## Development

```sh
cd frontend
npm install
npm start
```

- The frontend runs on port 3000 and proxies API requests to the backend (`https://localhost:8443`).

## Testing

```sh
npm test
```

## Notes

- Requires Node.js 22+ and npm
- See `package.json` for dependencies
- OIDC parameters are passed via URL and appended to API requests

## License

This project is licensed under the MIT License - see the [LICENSE](../LICENSE) file for details.

## Automated quality checks

Use Node.js 22 or newer (the project CI uses Node.js 24) and install with `npm ci`.

```sh
npm run test:unit
npm run test:coverage
npm run test:mutation
```

The unit suite mocks HTTP and Web eID; it does not initiate a real identity-provider session. It exercises request encoding and OIDC propagation, method selection and keyboard navigation, form validation/autofill, and authentication completion, errors, retries, cancellation and stale responses.

Coverage is collected for all application JavaScript except the browser mounting entry point (`src/index.js`), optional telemetry (`src/reportWebVitals.js`) and test setup. The gate requires 90% statements, functions and lines and 85% branches. Reports are written to `coverage/lcov-report/index.html` and `coverage/coverage-summary.json`.

Stryker mutates the same application scope, including the form and container code. It does not exclude mutation operators or individual survivors. The mutation gate requires at least 80%; a surviving mutation must be assessed rather than being assumed equivalent. Reports are written to `reports/mutation/mutation.html` and `reports/mutation/mutation.json`.

The Stryker sandbox uses `stryker-tmp/` because Jest on Windows can skip tests in a dot-prefixed sandbox directory. Sandboxes and reports remain local and are git-ignored; `cleanTempDir: false` preserves diagnostic artifacts. Configuration follows the [Stryker React guide](https://stryker-mutator.io/docs/stryker-js/guides/react/) and [Windows troubleshooting guidance](https://stryker-mutator.io/docs/stryker-js/troubleshooting/#no-tests-executed---jest-runner).
