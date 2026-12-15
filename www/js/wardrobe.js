const ACC=/accessor|jewel|necklace|earring|bracelet|ring\b|hair ornament|hairclip|hair ?clip|hairband|hair ?bow|headband|headwear|hat\b|cap\b|beret|ribbon|bow\b|choker|glasses|eyewear|mask|gloves?\b|scarf|bag\b|brooch|pin\b|tiara|crown|veil|wristband|anklet|belt\b|配饰|饰品|项链|耳环|耳饰|手链|手镯|戒指|发饰|发夹|发箍|发带|蝴蝶结|帽|眼镜|项圈|手套|围巾|包\b|胸针|头饰|面具/i;
export function isAccessory(o){
    if(o.kind)return o.kind==='accessory';
    if(/配饰|饰品|项链|耳环|手链|发饰|头饰/.test(o.name||''))return true;
    const tags=(o.tags||[]).map(t=>String(t.en||t)).filter(Boolean);
    return tags.length>0&&tags.every(t=>ACC.test(t));
}

// 角色保留试过的衣服。当前搭配 = 一套衣服 + 直接佩戴的配饰 + 套装附带的配饰。
export function worn(c, closet) {
    const local=new Map((c.outfits||[]).map(o=>[o.id,o]));
    const get=id=>closet[id]||local.get(id);
    const base=c.outfitMode==='fixed'?(get(c.outfitId)||c.outfits?.[0]):null;
    const pieces=new Map();
    if(base)pieces.set(base.id,base);
    for(const id of [...(base?.accessories||[]),...(c.accessoryIds||[])]){
        const piece=get(id);
        if(piece&&isAccessory(piece)&&!c.mutedAccessories?.includes(id))pieces.set(id,piece);
    }
    return pieces;
}
export function wear(c,o,closet){
    const active=worn(c,closet).has(o.id);
    c.outfits||=[];
    if(!c.outfits.some(x=>x.id===o.id))c.outfits.push(structuredClone(o));
    if(!isAccessory(o)){
        c.outfitId=active?'':o.id;
        c.outfitMode=active?'story':'fixed';
        c.mutedAccessories=[];
        return;
    }
    if(c.outfitId===o.id){c.outfitMode='story';c.outfitId='';}
    c.accessoryIds=(c.accessoryIds||[]).filter(id=>id!==o.id);
    c.mutedAccessories=(c.mutedAccessories||[]).filter(id=>id!==o.id);
    if(active)c.mutedAccessories.push(o.id);
    else c.accessoryIds.push(o.id);
}
