export async function transaction<T>(database:string, table:string, mode:IDBTransactionMode, action:(store:IDBObjectStore)=>IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve,reject)=>{
    const request = indexedDB.open(database,1)
    request.onupgradeneeded = () => request.result.createObjectStore(table)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  try {
    return await new Promise<T>((resolve,reject)=>{
      const tx = db.transaction(table,mode)
      tx.onabort = () => reject(tx.error)
      const request = action(tx.objectStore(table))
      tx.oncomplete = () => resolve(request.result)
    })
  } finally { db.close() }
}
