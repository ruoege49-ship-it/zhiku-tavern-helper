// 内置的通用词：构图、姿势、动作、表情、背景、光线、衣服。每条 [中文, 英文标签]，按小类分开
export const POOLS = [
    { k: 'comp', n: '构图', ic: 'cam', g: {
        '远近': [['特写', 'close-up, face focus'], ['脸部近景', 'portrait'], ['胸像', 'upper body'], ['半身', 'cowboy shot'], ['全身', 'full body'], ['远景', 'wide shot, very wide shot'], ['只拍手', 'hand focus, close-up']],
        '角度': [['平视', 'straight-on'], ['俯拍', 'from above'], ['仰拍', 'from below'], ['侧面', 'from side, profile'], ['背影', 'from behind'], ['斜着拍', 'dutch angle'], ['正上方往下', "bird's-eye view, from directly above"], ['地面往上', "worm's-eye view"]],
        '画面': [['居中', 'centered'], ['偏一边', 'rule of thirds'], ['前面有遮挡', 'foreground blur, depth of field'], ['透过窗户', 'through window'], ['镜子里', 'mirror, reflection'], ['看向镜头', 'looking at viewer'], ['不看镜头', 'looking away'], ['自拍角度', 'selfie, pov']],
    } },
    { k: 'pose', n: '姿势', ic: 'pose', g: {
        '站': [['站着', 'standing'], ['靠墙', 'against wall, leaning back'], ['倚着栏杆', 'leaning on railing'], ['单脚站', 'standing on one leg'], ['叉腰', 'hand on hip'], ['双手背后', 'arms behind back'], ['双手插兜', 'hands in pockets'], ['抱着手臂', 'crossed arms'], ['回头', 'looking back'], ['踮脚', 'tiptoes']],
        '坐': [['坐着', 'sitting'], ['坐在窗边', 'sitting on windowsill'], ['坐在台阶上', 'sitting on stairs'], ['坐在课桌上', 'sitting on desk'], ['抱膝坐', 'hugging own legs, sitting'], ['跪坐', 'seiza'], ['鸭子坐', 'wariza'], ['盘腿', 'indian style'], ['翘腿', 'crossed legs, sitting'], ['坐在地上', 'sitting on floor']],
        '躺 蹲': [['躺着', 'lying'], ['仰躺', 'on back'], ['趴着', 'on stomach'], ['侧躺', 'on side'], ['蹲下', 'squatting'], ['单膝跪', 'on one knee'], ['趴在桌上', 'head on desk'], ['四肢着地', 'all fours']],
        '手': [['托腮', 'chin rest, hand on own cheek'], ['比耶', 'v'], ['双手比心', 'heart hands'], ['手放胸口', 'hand on own chest'], ['捂嘴', 'hand over own mouth'], ['伸手', 'reaching towards viewer'], ['撩头发', 'hand in own hair'], ['揉眼睛', 'rubbing eyes']],
    } },
    { k: 'act', n: '动作', ic: 'run', g: {
        '日常': [['喝饮料', 'drinking, holding cup'], ['吃东西', 'eating'], ['看书', 'reading, holding book'], ['看手机', 'holding phone, looking at phone'], ['写字', 'writing, holding pen'], ['打伞', 'holding umbrella'], ['伸懒腰', 'stretching, arms up'], ['打哈欠', 'yawning'], ['梳头', 'brushing hair'], ['照镜子', 'looking at mirror']],
        '动起来': [['走路', 'walking'], ['跑', 'running'], ['跳起来', 'jumping'], ['转圈', 'twirling, spinning'], ['挥手', 'waving'], ['伸手够东西', 'reaching up'], ['弯腰', 'bent over'], ['骑自行车', 'riding bicycle']],
        '和东西': [['抱着玩偶', 'hugging stuffed toy'], ['摸猫', 'petting cat, cat'], ['拿着花', 'holding flower'], ['拿着气球', 'holding balloon'], ['戴耳机', 'headphones, listening to music'], ['拿相机', 'holding camera'], ['弹吉他', 'playing guitar'], ['提着包', 'holding bag']],
    } },
    { k: 'face', n: '表情', ic: 'face', g: {
        '开心': [['微笑', 'smile'], ['大笑', 'laughing, open mouth'], ['眯眼笑', 'closed eyes, smile'], ['得意', 'smug'], ['温柔', 'gentle smile, light smile'], ['吐舌头', 'tongue out']],
        '别的': [['害羞', 'blush, embarrassed'], ['发呆', 'blank stare'], ['困', 'sleepy, half-closed eyes'], ['生气', 'angry, pout'], ['哭', 'crying, tears'], ['惊讶', 'surprised, open mouth'], ['无奈', 'sweatdrop, wry smile'], ['冷淡', 'expressionless'], ['认真', 'serious'], ['眨眼', 'one eye closed']],
    } },
    { k: 'place', n: '背景', ic: 'place', g: {
        '室内': [['教室', 'classroom'], ['卧室', 'bedroom'], ['咖啡店', 'cafe'], ['图书馆', 'library'], ['厨房', 'kitchen'], ['浴室', 'bathroom'], ['便利店', 'convenience store'], ['电车里', 'train interior'], ['走廊', 'hallway'], ['空白背景', 'simple background, white background']],
        '经典': [['樱花树下', 'under cherry blossom tree, falling petals'], ['海洋馆', 'aquarium, fish tank, blue light'], ['水族箱前', 'in front of fish tank, silhouette'], ['摩天轮', 'ferris wheel, amusement park'], ['旋转木马', 'carousel, amusement park'], ['夏日祭', 'summer festival, paper lanterns, yukata crowd'], ['烟花大会', 'fireworks, night sky'], ['向日葵花田', 'sunflower field'], ['星空下', 'starry sky, night'], ['车站月台', 'train station platform'], ['雨中公交站', 'bus stop, rain'], ['旧书店', 'old bookstore, bookshelves'], ['温室', 'greenhouse, plants'], ['教堂', 'church interior, stained glass'], ['游泳池', 'swimming pool'], ['竹林', 'bamboo forest'], ['和风庭院', 'japanese garden, engawa'], ['废墟', 'ruins, overgrown'], ['魔法学院', 'magic academy, grand hall'], ['圣诞集市', 'christmas market, snow, lights'], ['屋顶花园', 'rooftop garden'], ['海边防波堤', 'seawall, ocean, wind'], ['水族馆隧道', 'aquarium tunnel, underwater light'], ['电玩城', 'arcade, neon'], ['天文台', 'observatory, telescope']],
        '室外': [['天台', 'rooftop'], ['街道', 'street, city'], ['公园', 'park'], ['海边', 'beach, ocean'], ['花田', 'flower field'], ['森林', 'forest'], ['雪地', 'snow'], ['雨天街头', 'rain, wet street'], ['夜市', 'night market, lanterns'], ['神社', 'shrine, torii'], ['樱花树下', 'cherry blossoms'], ['桥上', 'bridge, river']],
    } },
    { k: 'light', n: '光线', ic: 'sun', g: {
        '时间': [['白天', 'day, sunlight'], ['傍晚', 'sunset, orange sky'], ['夜晚', 'night'], ['清晨', 'morning, soft light'], ['阴天', 'cloudy, overcast']],
        '光': [['逆光', 'backlighting'], ['侧光', 'side lighting'], ['柔光', 'soft lighting'], ['霓虹灯', 'neon lights'], ['窗外的光', 'window light, light rays'], ['树影', 'dappled sunlight'], ['烛光', 'candlelight'], ['电影感', 'cinematic lighting']],
    } },
    { k: 'cloth', n: '衣服', ic: 'shirt', g: {
        '日常': [['白衬衫 百褶裙', 'white shirt, pleated skirt'], ['卫衣', 'hoodie'], ['毛衣', 'sweater'], ['T 恤 牛仔裤', 't-shirt, jeans'], ['连衣裙', 'sundress'], ['开衫', 'cardigan'], ['风衣', 'trench coat'], ['背带裤', 'overalls']],
        '校服': [['水手服', 'serafuku'], ['西装校服', 'school uniform, blazer, necktie'], ['运动服', 'track suit'], ['体操服', 'gym uniform']],
        '正式': [['西装', 'suit, necktie'], ['晚礼服', 'evening gown'], ['旗袍', 'china dress'], ['女仆装', 'maid'], ['和服', 'kimono'], ['浴衣', 'yukata'], ['婚纱', 'wedding dress']],
        '在家': [['睡衣', 'pajamas'], ['宽松大T恤', 'oversized shirt'], ['围裙', 'apron'], ['浴袍', 'bathrobe']],
        '季节': [['羽绒服 围巾', 'down jacket, scarf'], ['泳装', 'swimsuit'], ['雨衣', 'raincoat'], ['毛呢大衣', 'coat, winter clothes']],
        '幻想': [['魔法少女', 'magical girl'], ['骑士盔甲', 'armor, knight'], ['魔法师长袍', 'robe, wizard hat'], ['哥特洛丽塔', 'gothic lolita'], ['赛博朋克', 'cyberpunk, techwear']],
    } },
];
export const poolByKey = k => POOLS.find(p => p.k === k);
export const allItems = p => Object.values(p.g).flat();

// ── 讲逻辑：每条词的条件。前面抽到的和后面的对不上就不抽 ──
const A = {
    // 构图
    'from behind': 'noface', 'hand focus, close-up': 'noface handonly close', 'close-up, face focus': 'close', 'portrait': 'close', 'upper body': 'close', 'cowboy shot': 'mid',
    // 姿势
    'standing': 'st:stand', 'against wall, leaning back': 'st:stand', 'leaning on railing': 'st:stand out', 'standing on one leg': 'st:stand low', 'hand on hip': 'st:stand h1', 'arms behind back': 'st:stand h2', 'hands in pockets': 'st:stand h2', 'crossed arms': 'h2', 'looking back': '', 'tiptoes': 'st:stand low',
    'sitting': 'st:sit', 'sitting on windowsill': 'st:sit in', 'sitting on stairs': 'st:sit', 'sitting on desk': 'st:sit in', 'hugging own legs, sitting': 'st:sit low h2', 'seiza': 'st:sit low', 'wariza': 'st:sit low', 'indian style': 'st:sit low', 'crossed legs, sitting': 'st:sit low', 'sitting on floor': 'st:sit',
    'lying': 'st:lie', 'on back': 'st:lie', 'on stomach': 'st:lie', 'on side': 'st:lie', 'squatting': 'st:squat low', 'on one knee': 'st:squat low', 'head on desk': 'st:sit in', 'all fours': 'st:squat low',
    'chin rest, hand on own cheek': 'h1', 'v': 'h1', 'heart hands': 'h2', 'hand on own chest': 'h1', 'hand over own mouth': 'h1', 'reaching towards viewer': 'h1', 'hand in own hair': 'h1', 'rubbing eyes': 'h1 eyesbusy',
    // 动作
    'drinking, holding cup': 'h1', 'eating': 'h1', 'reading, holding book': 'h2 eyes', 'holding phone, looking at phone': 'h1 eyes', 'writing, holding pen': 'h1 eyes', 'holding umbrella': 'h1 out', 'stretching, arms up': 'h2', 'yawning': '', 'brushing hair': 'h1', 'looking at mirror': 'h1 eyes in',
    'walking': 'move', 'running': 'move', 'jumping': 'move', 'twirling, spinning': 'move', 'waving': 'h1', 'reaching up': 'h1', 'bent over': 'move', 'riding bicycle': 'move h2 out',
    'hugging stuffed toy': 'h2', 'petting cat, cat': 'h1', 'holding flower': 'h1', 'holding balloon': 'h1 out', 'headphones, listening to music': '', 'holding camera': 'h2 eyes', 'playing guitar': 'h2', 'holding bag': 'h1',
    // 表情
    'closed eyes, smile': 'closed', 'sleepy, half-closed eyes': 'closed', 'blank stare': '',
    // 背景
    'classroom': 'in day', 'bedroom': 'in', 'cafe': 'in', 'library': 'in', 'kitchen': 'in', 'bathroom': 'in', 'convenience store': 'in', 'train interior': 'in', 'hallway': 'in', 'simple background, white background': '',
    'rooftop': 'out', 'street, city': 'out', 'park': 'out', 'beach, ocean': 'out hot', 'flower field': 'out', 'forest': 'out', 'snow': 'out cold', 'rain, wet street': 'out', 'night market, lanterns': 'out night', 'shrine, torii': 'out', 'cherry blossoms': 'out', 'bridge, river': 'out',
    'under cherry blossom tree, falling petals': 'out', 'aquarium, fish tank, blue light': 'in', 'in front of fish tank, silhouette': 'in', 'ferris wheel, amusement park': 'out', 'carousel, amusement park': 'out', 'summer festival, paper lanterns, yukata crowd': 'out night hot', 'fireworks, night sky': 'out night', 'sunflower field': 'out day hot', 'starry sky, night': 'out night', 'train station platform': 'out', 'bus stop, rain': 'out', 'old bookstore, bookshelves': 'in', 'greenhouse, plants': 'in day', 'church interior, stained glass': 'in', 'swimming pool': 'hot', 'bamboo forest': 'out', 'japanese garden, engawa': 'out', 'ruins, overgrown': 'out', 'magic academy, grand hall': 'in', 'christmas market, snow, lights': 'out night cold', 'rooftop garden': 'out', 'seawall, ocean, wind': 'out', 'aquarium tunnel, underwater light': 'in', 'arcade, neon': 'in', 'observatory, telescope': 'in night',
    // 光线
    'day, sunlight': 'day', 'sunset, orange sky': 'day', 'night': 'night', 'morning, soft light': 'day', 'cloudy, overcast': 'day out', 'neon lights': 'night', 'window light, light rays': 'in day', 'dappled sunlight': 'out day', 'candlelight': 'in night',
    // 衣服
    'swimsuit': 'hot', 'down jacket, scarf': 'cold', 'coat, winter clothes': 'cold', 'pajamas': 'in', 'bathrobe': 'in', 'apron': 'in', 'raincoat': 'out', 'sundress': 'hot', 'yukata': 'hot',
};
export const attrsOf = en => new Set(String(A[en] || '').split(/\s+/).filter(Boolean));
const PAIRS = [['in', 'out'], ['night', 'day'], ['hot', 'cold']];
/** 已经抽到的 have（Set 的数组），这一条 en 能不能用在 cat 这一类 */
export function fits(have, cat, en) {
    const all = new Set(have.flatMap(s => [...s])); const a = attrsOf(en);
    if (cat === 'face' && all.has('noface')) return false;
    if (cat === 'pose' && all.has('close') && a.has('low')) return false;
    if (cat === 'pose' && all.has('handonly') && [...a].some(x => x.startsWith('st:'))) return false;
    if (cat === 'act' && a.has('move')) { const st = [...all].find(x => x.startsWith('st:')); if (st && st !== 'st:stand') return false; if (all.has('close')) return false; }
    if (cat === 'pose' && [...a].some(x => x.startsWith('st:')) && [...all].some(x => x.startsWith('st:'))) return false;
    const hands = s => (s.has('h2') ? 2 : s.has('h1') ? 1 : 0);
    if (hands(a) && have.reduce((n, s) => n + hands(s), 0) + hands(a) > 2) return false;
    if (cat === 'face' && a.has('closed') && (all.has('eyes') || all.has('eyesbusy'))) return false;
    for (const [x, y] of PAIRS) if ((a.has(x) && all.has(y)) || (a.has(y) && all.has(x))) return false;
    return true;
}
export const ORDER = ['comp', 'pose', 'act', 'face', 'place', 'light', 'cloth'];
export const blockedReason = (have, cat) => cat === 'face' && have.some(s => s.has('noface')) ? '看不到脸' : '';
