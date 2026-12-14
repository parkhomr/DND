// Use electron-builder's native NSIS reader for unsigned Linux cross-builds.
// The Linux Wine bundle in builder 26.18 lacks the Windows ntdll search path.
// Native Windows builds (including signed GitHub releases) use the standard path.
if (process.platform === 'linux') {
  const { WineVmManager } = require('app-builder-lib/out/vm/WineVm');
  const { UninstallerReader } = require('app-builder-lib/out/targets/nsis/nsisUtil');
  const exec = WineVmManager.prototype.exec;
  WineVmManager.prototype.exec = function (file, args, options, ...rest) {
    if (
      options?.env?.__COMPAT_LAYER === 'RunAsInvoker' &&
      args.length === 0 &&
      file.endsWith('.exe')
    )
      return UninstallerReader.exec(file, file.slice(0, -3) + '__uninstaller.exe');
    return exec.call(this, file, args, options, ...rest);
  };
}
require('electron-builder/cli.js');
