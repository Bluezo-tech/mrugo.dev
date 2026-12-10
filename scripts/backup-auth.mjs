// New Supabase secret keys are API keys, not JWTs. Keep them out of Bearer.
export function backupHeaders(key) {
  const headers = { apikey: key }
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`
  return headers
}

export function backupFetch(key, requestFetch = fetch) {
  return (input, init = {}) => {
    const headers = new Headers(init.headers)
    if (key.startsWith('sb_secret_') && headers.get('authorization') === `Bearer ${key}`) {
      headers.delete('authorization')
    }
    return requestFetch(input, { ...init, headers })
  }
}
