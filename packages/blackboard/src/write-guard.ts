/**
 * POST classification for the write lock (ADR 0006). Login, catalog search,
 * portal module refresh and some DWR calls are reads sent as POST.
 */

const READ_DWR_METHODS = new Set([
  'NautilusViewService.getViewInfo',
  'NautilusViewService.getUnreadCountViewInfo',
  'NautilusViewService.getEwsViewInfo',
]);

export function isReadPost(url: string, body: string): boolean {
  const path = new URL(url).pathname;
  if (path === '/webapps/login/' || path === '/webapps/login') return true;

  const dwr = /^\/webapps\/portal\/dwr_open\/call\/plaincall\/([^/]+)\.dwr$/.exec(path)?.[1];
  if (dwr !== undefined) return READ_DWR_METHODS.has(decodeURIComponent(dwr));

  const params = new URLSearchParams(body);
  if (path === '/webapps/portal/execute/tabs/tabAction') return params.get('action') === 'refreshAjaxModule';
  if (path === '/webapps/blackboard/execute/viewCatalog') return params.get('command') === 'NewSearch';
  return false;
}
