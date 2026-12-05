import { describe, expect, it } from 'vitest';
import { deployPaths } from '../../deploy-paths.mjs';

describe('deploy paths', () => {
  it('serves a project page from /<repo>/', () => {
    expect(deployPaths({ GITHUB_REPOSITORY: 'FerikHelix/risk-management-simulator' }))
      .toEqual({ site: 'https://ferikhelix.github.io', base: '/risk-management-simulator/' });
  });
  it('serves a <owner>.github.io repo from /', () => {
    expect(deployPaths({ GITHUB_REPOSITORY: 'owner/owner.github.io' })).toEqual({ site: 'https://owner.github.io', base: '/' });
  });
  it('uses / locally and lets BASE_PATH override', () => {
    expect(deployPaths({})).toEqual({ site: undefined, base: '/' });
    expect(deployPaths({ BASE_PATH: 'rms-test' })).toEqual({ site: undefined, base: '/rms-test/' });
  });
});
