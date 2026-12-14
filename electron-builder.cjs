module.exports = {
  appId: 'com.parkhomr.livingrealms',
  productName: 'Living Realms',
  asar: true,
  directories: { output: 'release' },
  files: [
    'desktop-out/**/*',
    'package.json',
    '!**/node_modules/{three,react,react-dom,lucide-react,express,zod,dotenv,@types}/**/*',
  ],
  extraResources: [{ from: 'desktop-out-web', to: 'game' }],
  artifactName: 'Living-Realms-${version}-${os}-${arch}.${ext}',
  publish: [{ provider: 'github', owner: 'parkhomr', repo: 'DND', releaseType: 'draft' }],
  linux: {
    artifactName: 'Living-Realms-linux-x86_64.AppImage',
    target: ['AppImage'],
    category: 'Game',
    executableName: 'living-realms',
    icon: 'build/icon.png',
    extraResources: [{ from: 'build/bin/cloudflared', to: 'cloudflared' }],
  },
  win: {
    target: ['nsis'],
    icon: 'build/icon.ico',
    extraResources: [{ from: 'build/bin/cloudflared.exe', to: 'cloudflared.exe' }],
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    deleteAppDataOnUninstall: false,
    differentialPackage: true,
  },
};
