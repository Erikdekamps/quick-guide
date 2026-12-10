// What the type check (npm run types) cannot see in the app's files.
interface Window {
  QuickGuide: any;
  QuickGuideWiki: any;
  QuickGuideData: any;
  QuickGuideApp: any;
  alt1?: any;
  L: any;
}
interface Error {
  code?: string;
}
