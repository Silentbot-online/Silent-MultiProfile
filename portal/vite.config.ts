import {defineConfig, type Plugin} from 'vite';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Keep the portal's plain JS entry and shared state together in one CSP-safe bundle.
const parts=['src/components/workspace.js','src/pages/dashboard.js','src/pages/start.js','src/pages/recorder.js','src/pages/showcase.js','src/pages/browsers.js','src/pages/profile-editor.js','src/pages/profile-table.js','src/pages/profile-tools.js','src/pages/team.js','src/pages/xlsx.js','src/pages/import-profiles.js','src/pages/activity-history.js','src/pages/account-security.js','src/pages/network.js','src/pages/settings.js','src/frontend/controller.js'];
const portal:Plugin={
  name:'multiprofile-workspace',
  enforce:'pre',
  transform(source,id){
    if(!id.replaceAll('\\','/').endsWith('/src/frontend/app.js'))return null;
    if(!source.includes('/* dashboard code */'))throw new Error('Missing workspace insertion point');
    const workspace=parts.map(p=>{
      const file=resolve(p);
      this.addWatchFile(file);
      return readFileSync(file,'utf8');
    }).join('\n');
    return {code:source.replace('/* dashboard code */',()=>workspace),map:null};
  }
};
export default defineConfig({
  plugins:[portal],
  build:{
    target:'es2022',minify:false,modulePreload:false,
    rollupOptions:{output:{entryFileNames:'app.js',assetFileNames:'style[extname]'}}
  }
});
