import fs from 'node:fs';
const dir='android/app/src/main/';
for(const name of ['MainActivity.java','ZhikuAlbum.java','ZhikuUpdate.java'])
    fs.copyFileSync('native/'+name,dir+'java/com/iflove/zhiku/'+name);
function patch(file,re,to){
    const s=fs.readFileSync(file,'utf8');
    if(!re.test(s)) throw Error(file);
    fs.writeFileSync(file,s.replace(re,to));
}
patch('android/variables.gradle',/minSdkVersion = [0-9]+/,'minSdkVersion = 26');
const file=dir+'AndroidManifest.xml';
if(!fs.readFileSync(file,'utf8').includes('android:largeHeap'))
    patch(file,/<application/, '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />\n    <application android:largeHeap="true"');

if(!fs.readFileSync(file,'utf8').includes('android.permission.REQUEST_INSTALL_PACKAGES'))
    patch(file,/<application/,'<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application');
const version=JSON.parse(fs.readFileSync('package.json','utf8')).version;
const [major,minor,revision]=version.split('.').map(Number);
patch('android/app/build.gradle',/versionCode \d+/,'versionCode '+(major*10000+minor*100+revision));
patch('android/app/build.gradle',/versionName "[^"]+"/,'versionName "'+version+'"');
