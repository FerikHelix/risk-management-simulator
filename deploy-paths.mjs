// Works out `site` and `base` for GitHub Pages from GITHUB_REPOSITORY ("owner/repo").
// Project pages are served from /<repo>/; a repo named <owner>.github.io is served from /.
// BASE_PATH overrides the base, which the e2e tests use to build under /rms-test/.
export function deployPaths(env = process.env) {
  const explicitBase = env.BASE_PATH;
  const repoSlug = env.GITHUB_REPOSITORY;
  if (!repoSlug) {
    return { site: undefined, base: normalise(explicitBase ?? '/') };
  }
  const [owner, repo] = repoSlug.split('/');
  const site = `https://${owner.toLowerCase()}.github.io`;
  const isUserSite = repo.toLowerCase() === `${owner.toLowerCase()}.github.io`;
  const base = explicitBase ?? (isUserSite ? '/' : `/${repo}/`);
  return { site, base: normalise(base) };
}

function normalise(base) {
  let b = base.startsWith('/') ? base : `/${base}`;
  if (!b.endsWith('/')) b += '/';
  return b;
}
