// Checks manifest.yml with Forge's own validator. Unlike `forge lint`, this needs no login, so CI can run it.
// It uses the validator that ships inside @forge/cli; if a CLI upgrade moves it, fall back to `forge lint`.
const { validate } = require('@forge/manifest');

validate(false).then((result) => {
  for (const issue of result.errors ?? []) {
    console.log(`${issue.level} (line ${issue.line}): ${issue.message}`);
  }
  const failed = !result.success || (result.errors ?? []).some((issue) => issue.level === 'error');
  console.log(failed ? 'manifest.yml is not valid.' : 'manifest.yml is valid.');
  process.exit(failed ? 1 : 0);
});
