    const tavernDark = () => {
        const style = P.getComputedStyle(DOC.body);
        const raw = style.getPropertyValue('--SmartThemeBodyColor').trim();
        const ctx = DOC.createElement('canvas').getContext('2d');
        if (!ctx) return !!P.matchMedia?.('(prefers-color-scheme: dark)').matches;
        ctx.fillStyle = style.color;
        if (raw) ctx.fillStyle = raw;
        ctx.fillRect(0, 0, 1, 1);
        const [r,g,b] = ctx.getImageData(0, 0, 1, 1).data;
        return .2126*r + .7152*g + .0722*b > 140;
    };
    const html = DOC.documentElement;
    const applyNight = () => {
        const o = getData().options, mode = o.nightMode || 'auto';
        const theme = Object.hasOwn(NIGHT_THEMES, o.nightTheme) ? o.nightTheme : 'mono';
        const dark = mode === 'night' || (mode === 'auto' && tavernDark());
        html.classList.toggle('pc-night', dark);
        html.classList.toggle('pc-day-claude', !dark && o.dayTheme === 'claude');
        for (const k of Object.keys(NIGHT_THEMES)) html.classList.toggle('pc-nt-' + k, k === theme);
    };
    applyNight();
    cleanups.push(onChange(applyNight));
    DOC.addEventListener('zhiku:before-open', applyNight);
    const followHost = new P.MutationObserver(() => {
        if ((getData().options.nightMode || 'auto') === 'auto') applyNight();
    });
    for (const node of [html, DOC.body]) followHost.observe(node, { attributes:true, attributeFilter:['class','style'] });
    cleanups.push(() => {
        followHost.disconnect();
        html.classList.remove('pc-day-claude');
        DOC.removeEventListener('zhiku:before-open', applyNight);
    });
