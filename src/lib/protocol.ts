export const GAME_PROTOCOL = 'atlas-2';
export type UpdateState = {
  phase:
    | 'idle'
    | 'checking'
    | 'current'
    | 'downloading'
    | 'ready'
    | 'installing'
    | 'error'
    | 'development';
  version: string;
  next?: string;
  percent?: number;
  bytes?: number;
  total?: number;
  blocked: boolean;
  hosting: boolean;
  deferred: boolean;
};
export type DesktopBridge = {
  status: () => Promise<UpdateState>;
  updates: (listener: (state: UpdateState) => void) => () => void;
  action: (
    action:
      | 'import'
      | 'check'
      | 'install'
      | 'later'
      | 'host'
      | 'stop'
      | 'home'
      | 'fullscreen'
      | 'windowed',
  ) => Promise<string>;
  connect: (url: string) => Promise<string>;
};
declare global {
  interface Window {
    realms?: DesktopBridge;
  }
}
