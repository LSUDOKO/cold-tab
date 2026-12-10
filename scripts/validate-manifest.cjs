// Checks manifest.yml with Forge's own validator. Unlike `forge lint`, this needs no login, so CI can run it.
// It uses the validator that ships inside @forge/cli; if a CLI upgrade moves it, fall back to `forge lint`.
const { validate } = require('@forge/manifest');

// `forge deploy` accepts app.rovo and `forge lint` asks for it, but the JSON schema bundled with
// @forge/manifest 13.10.0 does not list it yet. Remove this once the bundled schema catches up.
const KNOWN_FALSE_ERRORS = ["app should NOT have additional property 'rovo'"];

validate(false).then((result) => {
  const issues = (result.errors ?? []).filter((issue) => !KNOWN_FALSE_ERRORS.includes(issue.message));
  for (const issue of issues) {
    console.log(`${issue.level} (line ${issue.line}): ${issue.message}`);
  }
  const failed = issues.some((issue) => issue.level === 'error');
  console.log(failed ? 'manifest.yml is not valid.' : 'manifest.yml is valid.');
  process.exit(failed ? 1 : 0);
});
