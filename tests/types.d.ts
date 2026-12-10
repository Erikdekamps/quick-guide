// What the type check (npm run types) cannot see in the tests.
import 'playwright-core';

declare module 'playwright-core' {
  interface Page {
    errors: string[];
    keepRan: any;
  }
}

declare global {
  interface Window {
    writes: any;
    reads: any;
    draws: any;
    alt1Calls: any;
    capeReads: any;
    __clip: any;
    __copy: any;
    __cmd: any;
  }
}
