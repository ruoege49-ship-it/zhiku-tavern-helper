            const paired = mode === 'book';
            const views = [];
            for (let n = 0; n < pages.length;) {
                const first = n, p = pages[n++];
                if (!paired || !first || n === pages.length) {
                    views.push({ first, bookPage: paired, src: () => url(p), caps: p.caps || '', label: paired ? '第 ' + (first+1) + ' / ' + pages.length + ' 页' : '第 ' + p.id + ' 楼 ' + p.page + '/' + p.total + ' 页' });
                    continue;
                }
                const right = pages[n++];
                views.push({ first, bookPage: true, spread: true, label: '第 ' + (first+1) + '–' + n + ' / ' + pages.length + ' 页',
                    filename: 'zhiku_' + (first+1) + '-' + n + '.png', src: () => joinSpread([p,right]) });
            }
            async function joinSpread(pair) {
                const imgs = await Promise.all(pair.map(async page => {
                    const src = await url(page);
                    if (!src) throw Error('缺少原图');
                    const img = doc.createElement('img');
                    img.crossOrigin = 'anonymous';
                    img.src = src;
                    await img.decode();
                    return img;
                }));
                const ratio = imgs.map(im => im.naturalWidth / im.naturalHeight);
                const aspect = ratio[0]+ratio[1];
                const h = Math.floor(Math.min(Math.max(...imgs.map(im=>im.naturalHeight)),8192/aspect,8192,Math.sqrt(16000000/aspect)));
                const widths = ratio.map(r=>Math.round(h*r));
                const canvas = doc.createElement('canvas');
                canvas.width = widths[0]+widths[1]; canvas.height = h;
                const g = canvas.getContext('2d');
                imgs.forEach((im,i)=>{
                    const page = pair[i], w = widths[i];
                    g.save();
                    if (i) g.translate(widths[0],0);
                    g.beginPath(); g.rect(0,0,w,h); g.clip();
                    if (page.mono) g.filter = 'grayscale(1) contrast(1.06)';
                    g.drawImage(im,0,0,w,h);
                    g.filter = 'none';
                    const caps = page.captionSource;
                    if (page.caps && caps?.ok) {
                        const px = w * ({xs:.019,s:.024,m:.03,l:.036}[opts().comicCapSize] || .024);
                        const lines = arr => (arr||[]).map(capLine).filter(Boolean).flatMap(t=>t.split(/\n+/)).map(comicLineKind).filter(Boolean);
                        const header = lines(caps.pageTexts).map(x=>x.text).join(' ');
                        if (header) canvasBubble(g,{kind:'narr',text:header},px,px,w*.75,h*.2,px,false);
                        caps.panelTexts.forEach((panel,j)=>{
                            const count = caps.panelTexts.length;
                            const b = caps.boxes?.[j] || {x:0,y:j/count,w:1,h:1/count};
                            const rows = lines(panel);
                            rows.forEach((line,k)=>{
                                const x = line.kind==='narr' ? .05 : k%2 ? .3 : .7;
                                const y = .08 + .78*k/rows.length;
                                canvasBubble(g,line,w*(b.x+x*b.w),h*(b.y+y*b.h),w*b.w*.48,h*b.h*.65,px,capOpts().vertical);
                            });
                        });
                    }
                    g.restore();
                });
                const data = canvas.toDataURL('image/png');
                canvas.width = canvas.height = 0;
                if (data === 'data:,') throw Error('拼图太大');
                return data;
            }
            pcGallery(doc, views, paired ? Math.min(turned,views.length-1) : at, {
                onClose: n => { if (!book.isConnected) return; at = views[n].first; build(); }
            });
