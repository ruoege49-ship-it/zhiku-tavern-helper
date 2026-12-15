import fs from 'node:fs';
const dir='android/app/src/main/';
for(const name of ['MainActivity.java','ZhikuAlbum.java'])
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
