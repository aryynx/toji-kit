# Releasing

Three packages share one version: `tojikit` on npm, `create-tojikit` on npm and `tojikit` on PyPI.
Set it in `packages/cli/package.json`, `packages/create-tojikit/package.json` (the version and the
`tojikit` dependency), `packages/cli-python/pyproject.toml` and
`packages/core/generator/manifest.json`. A published version can never be reused.

## First release

npm can only be told to trust the workflow once a package exists, so publish npm by hand once:

```sh
pnpm install && pnpm test
npm login
(cd packages/cli && npm publish)
(cd packages/create-tojikit && npm publish)
```

Then, for later releases:

- **npm:** for each of the two packages, Settings > Trusted publisher: GitHub Actions, repository
  `aryynx/toji-kit`, workflow `release.yml`.
- **PyPI:** Account settings > Publishing > add a pending publisher: project `tojikit`, repository
  `aryynx/toji-kit`, workflow `release.yml`, environment `pypi`. This works before the first release.

PyPI by hand instead:

```sh
python packages/cli-python/build.py
uv publish packages/cli-python/dist/*
```

## Later releases

Publish a GitHub release. The workflow tests, builds and publishes all three.
