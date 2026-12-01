// 微信开放数据域 - 双榜（道行战力榜 / 破煞得分榜）渲染
const sharedCanvas = wx.getSharedCanvas();
const ctx = sharedCanvas.getContext('2d');

let cachedEntries = [];
let currentTab = 'power';

function drawEmptyOrList() {
  const w = sharedCanvas.width || 320;
  const h = sharedCanvas.height || 300;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#181613';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(218, 179, 98, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  if (!cachedEntries.length) {
    ctx.fillStyle = '#d4c6a8';
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      currentTab === 'power' ? '暂无好友道行战力记录' : '暂无好友破煞分数记录',
      w / 2,
      h / 2 - 8,
    );
    ctx.fillStyle = 'rgba(212, 198, 168, 0.6)';
    ctx.font = '12px sans-serif';
    ctx.fillText('炼器升阶后转发，与微信道友一较高下', w / 2, h / 2 + 18);
    return;
  }

  const rowH = 48;
  const maxRows = Math.min(cachedEntries.length, Math.floor((h - 18) / rowH));
  const unitLabel = currentTab === 'power' ? '战力' : '分';
  for (let i = 0; i < maxRows; i++) {
    const item = cachedEntries[i];
    const y = 10 + i * rowH;

    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.015)';
    ctx.fillRect(10, y, w - 20, rowH - 6);

    ctx.fillStyle = i < 3 ? '#f0c465' : '#9c927d';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`第${i + 1}`, 20, y + 26);

    ctx.fillStyle = '#efe5d0';
    ctx.font = '14px sans-serif';
    const name = (item.nickname || '无名道友').slice(0, 8);
    ctx.fillText(name, 68, y + 26);

    ctx.fillStyle = currentTab === 'power' ? '#ffd463' : '#6ce6c1';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${item.val || 0} ${unitLabel}`, w - 20, y + 26);
  }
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
  if (typeof wx.getFriendCloudStorage !== 'function') {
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
          val: parseEntryValue(u, key),
        }))
        .filter((u) => u.val > 0)
        .sort((a, b) => b.val - a.val);
      drawEmptyOrList();
    },
    fail: () => {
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
    if (data.width && data.height) {
      sharedCanvas.width = data.width;
      sharedCanvas.height = data.height;
    }
    refreshFriendCloudStorage();
  }
});
