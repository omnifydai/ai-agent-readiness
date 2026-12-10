import type { ClientConfig } from 'payload'

/** `/api/...` URL that respects a custom `serverURL` and `routes.api` */
export const apiURL = (config: ClientConfig, path: string) =>
  `${config.serverURL || ''}${config.routes.api}${path}`
