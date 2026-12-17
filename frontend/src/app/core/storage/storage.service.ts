import { Injectable } from '@angular/core';
import localforage from 'localforage';

@Injectable({
  providedIn: 'root',
})
export class StorageService {
  private readonly storage = localforage.createInstance({
    name: 'HireTrack',
    storeName: 'application_storage',
    version: 1,
    description: 'Persistent client-side data for HireTrack.',
    driver: localforage.INDEXEDDB,
  });
  private readonly isIndexedDbReady = this.initializeIndexedDb();

  async getItem<T>(key: string): Promise<T | null> {
    await this.isIndexedDbReady;
    return this.storage.getItem<T>(key);
  }

  async setItem<T>(key: string, value: T): Promise<T> {
    await this.isIndexedDbReady;
    return this.storage.setItem<T>(key, value);
  }

  async removeItem(key: string): Promise<void> {
    await this.isIndexedDbReady;
    await this.storage.removeItem(key);
  }

  async clear(): Promise<void> {
    await this.isIndexedDbReady;
    await this.storage.clear();
  }

  async getActiveDriver(): Promise<string> {
    await this.isIndexedDbReady;
    return this.storage.driver();
  }

  private async initializeIndexedDb(): Promise<void> {
    await this.storage.setDriver(localforage.INDEXEDDB);

    if (this.storage.driver() !== localforage.INDEXEDDB) {
      throw new Error('HireTrack storage failed to initialize with IndexedDB.');
    }

    await this.storage.ready();
  }
}
