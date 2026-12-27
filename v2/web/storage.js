import {fresh,checkState} from './core.js';

export const desktop = location.origin === 'http://127.0.0.1:48761';
export async function bridge(action, params = {}) {
  const response = await fetch('/desktop', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,...params})
  });
  if (!response.ok) throw Error('Desktop data changed or the bar closed. Reopen and retry.');
  return response.json();
}

function open() {
  return new Promise((resolve,reject) => {
    const req = indexedDB.open('college-v2',1);
    req.onupgradeneeded = () => req.result.createObjectStore('workspaces');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function transaction(account, change, backup = false) {
  if (desktop) {
    const {state,version} = await bridge('read',{account});
    checkState(state,account);
    if (change) {
      change(state);
      checkState(state,account);
      await bridge('save',{account,version,state,backup});
    }
    return state;
  }
  const db = await open();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('workspaces',change ? 'readwrite' : 'readonly');
    const store = tx.objectStore('workspaces');
    const req = store.get(account);
    let state;
    req.onsuccess = () => {
      try {
        state = checkState(req.result || fresh(account),account);
        if (!change) return;
        if (backup) store.put(state,'before:' + account);
        change(state);
        store.put(checkState(state,account),account);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(state);
    tx.onabort = () => reject(tx.error || Error('Save aborted. Previous data kept.'));
    db.close();
  });
}

export async function recovery(account) {
  if (desktop) return bridge('backup',{account});
  const db = await open();
  return new Promise((resolve,reject) => {
    const req = db.transaction('workspaces').objectStore('workspaces').get('before:'+account);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    db.close();
  });
}

