declare module 'NeteaseCloudMusicApi/util/request' {
  const request: (...args: unknown[]) => Promise<unknown>
  export = request
}

declare module 'NeteaseCloudMusicApi/module/login_qr_key' {
  const loginQrKey: (query: Record<string, unknown>, request: (...args: unknown[]) => Promise<unknown>) => Promise<{
    status: number
    body: unknown
    cookie?: string[]
  }>
  export = loginQrKey
}

declare module 'NeteaseCloudMusicApi/module/login_qr_check' {
  const loginQrCheck: (query: Record<string, unknown>, request: (...args: unknown[]) => Promise<unknown>) => Promise<{
    status: number
    body: unknown
    cookie?: string[]
  }>
  export = loginQrCheck
}
