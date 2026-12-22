export {};
type OpenResult = {ok:boolean;filePath?:string;file?:import('./projectFile').CapProjFile;missingMedia?:Array<{fileName:string}>};
type SaveResult = {ok:boolean;filePath?:string};
declare global { interface Window { kdmv?: {
  generateCaptions(payload: {src:string; language?:'km'|'en'|'auto'; font?:string; whisperScript?:string; python?:string}): Promise<{segments:Array<{start:number;end:number;text:string;words?:Array<string|{word:string;start:number;end:number}>}>}>;
  openProject():Promise<OpenResult>;
  openProjectPath(filePath:string):Promise<OpenResult>;
  saveProject(payload:{project:unknown;filePath?:string}):Promise<SaveResult>;
  saveProjectAs(payload:{project:unknown}):Promise<SaveResult>;
  ffmpegStatus():Promise<{installed:boolean;version?:string;canDrawText?:boolean}>;
  pickMedia():Promise<string[]>;
  getPathForFile(file:File):string;
  exportCaptions(payload:{content:string;format:'srt'|'ass'}):Promise<{ok:boolean;filePath?:string}>;
  ensureProxy(payload:{clipId:string;sourcePath:string}):Promise<{clipId:string;proxySrc:string}>;
  clearProxyCache():Promise<{freedBytes:number}>;
  onProxyProgress(callback:(progress:{clipId:string;percent:number;status:string;error?:string})=>void):()=>void;
  startFfmpegExport(payload: unknown): Promise<void>;
  cancelFfmpegExport():Promise<{ok:boolean}>;
  openExportFolder(filePath:string):Promise<{ok:boolean}>;
  onExportProgress(callback: (progress:{percent:number})=>void): ()=>void;
  onExportComplete(callback: (result:{ok:boolean;output?:string;error?:string;canceled?:boolean;skipped?:string[]})=>void): ()=>void;
} } }
