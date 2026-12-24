/** Names for what usePolling keeps in memory, shared by the pages and prefetch(). */
export const listKey = (everyone: boolean) => (everyone ? 'requests:all' : 'requests:mine');
export const threadKey = (id: string) => `request:${id}`;
