(() => {
    const assets = new URL(".", document.currentScript.src);
    const opponent = document.getElementById('opp'), stage = document.getElementById('stage');
    // Clockwise correction, face center (percent of source), and magnification.
    // Keep the original assets intact. A circular crop conceals the rotated edges.
    const frames = {
        "banjo kazooie": [30, 50, 50, 1],
        "bayonetta": [38, 52, 56, 1.18],
        "bowser": [12, 54, 52, 1.18],
        "bowser jr": [23, 50, 50, 1.18],
        "byleth": [36, 48, 44, 1.18],
        "captain falcon": [51, 42, 48, 1.18],
        "charizard": [29, 55, 57, 1.18],
        "chrom": [32, 52, 47, 1.18],
        "cloud": [42, 56, 54, 1.12],
        "corrin": [47, 48, 51, 1.18],
        "daisy": [18, 52, 52, 1.19],
        "dark pit": [37, 57, 52, 1.3],
        "dark samus": [34, 47, 44, 1.18],
        "diddy kong": [77, 53, 55, 1.18],
        "donkey kong": [60, 59, 52, 1.18],
        "dr mario": [41, 54, 55, 1.04],
        "duck hunt": [65, 55, 54, 1],
        "falco": [17, 54, 48, 1.18],
        "fox": [56, 48, 44, 1.18],
        "ganondorf": [35, 52, 51, 1.18],
        "greninja": [37, 44, 57, 1.18],
        "hero": [49, 51, 53, 1.18],
        "ice climbers": [57, 53, 52, 1],
        "ike": [42, 55, 57, 1.18],
        "incineroar": [29, 51, 47, 1.18],
        "inkling": [28, 51, 55, 1.18],
        "isabelle": [50, 55, 55, 1.1],
        "ivysaur": [51, 57, 51, 1.18],
        "jigglypuff": [76, 55, 59, 1.18],
        "joker": [57, 59, 63, 1.21],
        "kazuya": [32, 53, 54, 1.13],
        "ken": [43, 44, 49, 1.18],
        "king dedede": [23, 52, 54, 1.18],
        "king k rool": [33, 54, 51, 1.08],
        "kirby": [23, 50, 47, 1],
        "link": [30, 48, 55, 1.18],
        "little mac": [43, 52, 51, 1.18],
        "lucario": [0, 55, 57, 1.18],
        "lucas": [26, 53, 53, 1.02],
        "lucina": [42, 57, 52, 1.18],
        "luigi": [34, 46, 59, 1.06],
        "mario": [57, 55, 59, 1.18],
        "marth": [36, 52, 56, 1.18],
        "mega man": [49, 55, 53, 1.18],
        "meta knight": [32, 53, 44, 1.18],
        "mewtwo": [20, 52, 55, 1.1],
        "mii brawler": [22, 53, 49, 1.18],
        "mii gunner": [24, 56, 58, 1.18],
        "mii swordfighter": [46, 56, 59, 1.18],
        "min min": [40, 55, 57, 1.1],
        "mr game watch": [14, 55, 49, 1],
        "mythra": [17, 50, 54, 1.18],
        "ness": [34, 54, 53, 1.18],
        "olimar": [39, 55, 55, 1.04],
        "pac-man": [27, 50, 54, 1.06],
        "palutena": [30, 57, 56, 1.17],
        "peach": [46, 53, 53, 1.18],
        "pichu": [29, 55, 58, 1],
        "pikachu": [42, 53, 54, 1],
        "piranha plant": [32, 48, 51, 1.18],
        "pit": [32, 50, 54, 1.18],
        "pokemon trainer": [42, 50, 50, 1.18],
        "pyra": [62, 53, 48, 1.18],
        "richter": [25, 56, 48, 1.18],
        "ridley": [32, 50, 50, 1],
        "rob": [29, 50, 50, 1],
        "robin": [60, 45, 50, 1.18],
        "rosalina luma": [47, 56, 52, 1.14],
        "roy": [55, 50, 53, 1.18],
        "ryu": [45, 49, 53, 1.18],
        "samus": [30, 42, 50, 1.18],
        "sephiroth": [54, 51, 55, 1.18],
        "sheik": [40, 44, 45, 1.18],
        "shulk": [36, 52, 53, 1.13],
        "simon": [30, 52, 48, 1.18],
        "snake": [31, 51, 54, 1.17],
        "sonic": [48, 56, 52, 1.1],
        "sora": [45, 56, 55, 1.18],
        "squirtle": [68, 42, 43, 1.18],
        "steve": [44, 52, 54, 1],
        "terry": [65, 45, 50, 1.18],
        "toon link": [45, 53, 53, 1.18],
        "villager": [61, 52, 51, 1.18],
        "wario": [40, 50, 51, 1.18],
        "wii fit trainer": [32, 50, 50, 1.18],
        "wolf": [43, 51, 51, 1.18],
        "yoshi": [52, 50, 46, 1],
        "young link": [27, 52, 52, 1.18],
        "zelda": [56, 49, 54, 1.18],
        "zero suit samus": [45, 48, 53, 1.18]
    };
    function portrait() {
        const key = opponent.value.toLowerCase().replaceAll('.', '').replace(' & ', ' ');
        const image = document.getElementById('portrait');
        const [angle,x,y,scale] = frames[key] || [0,50,50,1];
        image.style.transform = `rotate(${angle}deg) scale(${scale}) translate(${50-x}%,${50-y}%)`;
        image.src = new URL('fighters/' + key + '.webp', assets).href;
    }
    // Platform silhouettes in the same order as the stages in the data file.
    const layouts = {
        'Final Destination': [], Battlefield: [[8,20],[38,20],[23,7]],
        'Small Battlefield': [[7,18],[39,18]], Smashville: [[23,16]],
        'Town & City': [[2,17],[23,10],[44,17]], 'Pokémon Stadium 2': [[6,17],[40,17]],
        'Kalos Pokémon League': [[0,13],[46,13]], 'Hollow Bastion': [[23,14]],
        "Yoshi's Story": [[5,19],[41,19],[23,6]], 'Lylat Cruise': [[2,19],[23,13],[44,19]],
        'Northern Cave': [[6,20],[40,11]]
    };
    // Straight walls under the ledges
    const walled = {'Kalos Pokémon League': 2, "Yoshi's Story": 5};
    function arena() {
        const inset = walled[stage.value];
        document.getElementById('arena').innerHTML = (inset ?
            `<path fill="#3056b8" d="M${inset} 28H${64-inset}V45H${inset}Z"/><path fill="#4b9ffa" d="M${inset} 28H${64-inset}V33H${inset+6}V45H${inset}Z"/>` :
            '<path fill="#3056b8" d="M3 28H61L39 45H25Z"/><path fill="#4b9ffa" d="M8 30H56L29 40Z"/>') +
            '<path fill="#91faff" d="M2 25H62V30H2Z"/>' +
            (layouts[stage.value] || []).map(([x,y]) => '<rect x="'+x+'" y="'+y+'" width="18" height="4" fill="#b0d4ff"/>').join('');

    }
    // The native picker remains the touch and keyboard target. Its visual
    // label can wrap to two lines instead of truncating longer names.
    for (const field of [opponent,stage]) {
        const label = document.createElement('span');
        label.className = 'pick-name';
        label.setAttribute('aria-hidden', 'true');
        field.after(label);
        const sync = () => { label.textContent = field.value; };
        field.addEventListener('change', sync);
        sync();
    }
    portrait(); arena();
    opponent.addEventListener('change', portrait);
    stage.addEventListener('change', arena);
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register(document.body.dataset.worker || 'sw.js').catch(err => console.warn('Offline installation failed', err));
    }
})();
