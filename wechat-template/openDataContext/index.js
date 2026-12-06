// 微信开放数据域 - 双榜（道行战力榜 / 破煞得分榜）渲染
const sharedCanvas = wx.getSharedCanvas();
const ctx = sharedCanvas.getContext('2d');

let cachedEntries = [];
let currentTab = 'power';
let currentDpr = 1;
let lastErrorMsg = '';
const avatarCache = new Map();

function ensureAvatar(url) {
  if (!url || typeof wx.createImage !== 'function') return null;
  const existing = avatarCache.get(url);
  if (existing) return existing;
  try {
    const img = wx.createImage();
    const record = { img, loaded: false, failed: false };
    avatarCache.set(url, record);
    img.onload = () => {
      record.loaded = true;
      drawEmptyOrList();
    };
    img.onerror = () => {
      record.failed = true;
    };
    img.src = url;
    return record;
  } catch (_e) {
    return null;
  }
}

function drawAvatarOrBadge(x, cy, item) {
  const radius = 14;
  const record = ensureAvatar(item.avatarUrl);
  if (record && record.loaded && !record.failed) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(record.img, x - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(240, 196, 101, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  ctx.fillStyle = 'rgba(240, 196, 101, 0.16)';
  ctx.beginPath();
  ctx.arc(x, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 196, 101, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#f0c465';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((item.nickname || '道').slice(0, 1), x, cy);
}

function drawEmptyOrList() {
  const dpr = Math.max(1, currentDpr);
  const w = Math.max(200, (sharedCanvas.width || 320) / dpr);
  const h = Math.max(200, (sharedCanvas.height || 300) / dpr);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#181613';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(218, 179, 98, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  if (lastErrorMsg) {
    ctx.fillStyle = '#f39b6d';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('好友榜单读取受阻', w / 2, h / 2 - 14);
    ctx.fillStyle = 'rgba(212, 198, 168, 0.72)';
    ctx.font = '12px sans-serif';
    ctx.fillText(lastErrorMsg.slice(0, 28), w / 2, h / 2 + 12);
    ctx.restore();
    return;
  }

  if (!cachedEntries.length) {
    ctx.fillStyle = '#d4c6a8';
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      currentTab === 'power' ? '暂无好友道行战力记录' : '暂无好友破煞分数记录',
      w / 2,
      h / 2 - 12,
    );
    ctx.fillStyle = 'rgba(212, 198, 168, 0.62)';
    ctx.font = '12px sans-serif';
    ctx.fillText('上阵破境或转发战报，与微信好友一较高下', w / 2, h / 2 + 16);
    ctx.restore();
    return;
  }

  const rowH = 48;
  const maxRows = Math.min(cachedEntries.length, Math.floor((h - 18) / rowH));
  const unitLabel = currentTab === 'power' ? '战力' : '分';
  for (let i = 0; i < maxRows; i++) {
    const item = cachedEntries[i];
    const y = 10 + i * rowH;
    const rowMidY = y + (rowH - 6) / 2;

    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.015)';
    ctx.fillRect(10, y, w - 20, rowH - 6);

    ctx.fillStyle = i < 3 ? '#f0c465' : '#9c927d';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${i + 1}`, 18, rowMidY);

    drawAvatarOrBadge(60, rowMidY, item);

    ctx.fillStyle = '#efe5d0';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'left';
    const name = (item.nickname || '无名道友').slice(0, 7);
    ctx.fillText(name, 82, rowMidY);

    ctx.fillStyle = currentTab === 'power' ? '#ffd463' : '#6ce6c1';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${item.val || 0} ${unitLabel}`, w - 18, rowMidY);
  }

  ctx.restore();
}

function parseEntryValue(entry, targetKey) {
  if (!entry || !Array.isArray(entry.KVDataList)) return 0;
  for (let i = 0; i < entry.KVDataList.length; i++) {
    const kv = entry.KVDataList[i];
    if (kv && kv.key === targetKey) {
      try {
        const parsed = JSON.parse(kv.value);
        return Number(parsed && parsed.wxgame ? parsed.wxgame.score : kv.value) || 0;
      } catch (_e) {
        return Number(kv.value) || 0;
      }
    }
  }
  return 0;
}

function refreshFriendCloudStorage() {
  const key = currentTab === 'power' ? 'lingzhen_power' : 'lingzhen_score';
  lastErrorMsg = '';
  if (typeof wx.getFriendCloudStorage !== 'function') {
    lastErrorMsg = '当前环境未提供好友托管接口';
    drawEmptyOrList();
    return;
  }
  wx.getFriendCloudStorage({
    keyList: ['lingzhen_power', 'lingzhen_score'],
    success: (res) => {
      const list = (res && res.data) || [];
      cachedEntries = list
        .map((u) => ({
          nickname: u.nickname || '道友',
          avatarUrl: u.avatarUrl || '',
          val: parseEntryValue(u, key),
        }))
        .filter((u) => u.val > 0)
        .sort((a, b) => b.val - a.val);
      drawEmptyOrList();
    },
    fail: (err) => {
      lastErrorMsg =
        err && err.errMsg ? String(err.errMsg) : '请在设置中开启微信好友关系授权';
      drawEmptyOrList();
    },
  });
}

wx.onMessage((data) => {
  if (!data || typeof data !== 'object') return;
  if (data.type === 'renderRank') {
    if (data.tab === 'power' || data.tab === 'score') {
      currentTab = data.tab;
    }
    if (typeof data.dpr === 'number' && Number.isFinite(data.dpr)) {
      currentDpr = Math.max(1, Math.min(3, data.dpr));
    }
    refreshFriendCloudStorage();
  }
});
