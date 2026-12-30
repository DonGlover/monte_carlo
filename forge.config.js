const { VitePlugin } = require('@electron-forge/plugin-vite');
const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseV1Options, FuseVersion } = require('@electron/fuses');

module.exports = {
  packagerConfig: {
    asar: true,
    // Branding (merged from the old forge.config.ts). NOTE: icon/setupIcon
    // entries were intentionally omitted — no public/icon assets exist yet.
    // Add real icon files and the corresponding packager/squirrel options
    // before shipping installers.
    name: 'MonteCarlo',
    executableName: 'monte-carlo',
    appVersion: '1.0.0',
    win32metadata: {
      ProductName: 'Monte Carlo Retirement Simulator',
      CompanyName: 'Monte Carlo',
      FileDescription: 'Retirement Monte Carlo Simulator',
    },
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: {
        name: 'MonteCarlo',
        setupExe: 'MonteCarloSetup.exe',
        authors: 'Monte Carlo',
        description: 'Retirement Monte Carlo Simulator',
      },
    },
    {
      name: '@electron-forge/maker-zip',
      platforms: ['darwin'],
    },
    {
      name: '@electron-forge/maker-deb',
      config: {},
    },
    {
      name: '@electron-forge/maker-rpm',
      config: {},
    },
  ],
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: 'src/main/main.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          // Simulation worker — spawned per run by src/main/simulation/
          // sim-runner.ts. Shares vite.main.config.ts and emits
          // .vite/build/sim-worker.js next to main.js.
          entry: 'src/main/sim-worker.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          entry: 'src/preload/preload.ts',
          config: 'vite.preload.config.ts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
    // Fuses are used to enable/disable various Electron functionality
    // at package time, before code signing the application
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};
