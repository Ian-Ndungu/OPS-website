let tracking = true
let snapshot = { pending: 0, completed: 0, failed: false }
const listeners = new Set()
const publish = update => {
  snapshot = { ...snapshot, ...update }
  listeners.forEach(listener => listener())
}
export const startup = {
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  getSnapshot: () => snapshot,
  finish() { tracking = false },
}
export async function trackStartup(task) {
  if (!tracking) return task()
  publish({ pending: snapshot.pending + 1 })
  try {
    return await task()
  } catch (error) {
    if (!error.status || error.status >= 500 || error.status === 429) publish({ failed: true })
    throw error
  } finally {
    publish({ pending: snapshot.pending - 1, completed: snapshot.completed + 1 })
  }
}
