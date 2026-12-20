/** Only what the tests use. All of Node's types would make the app's code look like it runs there. */
declare module 'node:sqlite' {
  export class DatabaseSync {
    constructor(path: string);
    exec(source: string): void;
    prepare(source: string): {
      run(...params: (string | number)[]): unknown;
      all(...params: (string | number)[]): unknown[];
    };
  }
}
