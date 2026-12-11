// ============================================================
//  services/local-store.js —— 本地（wx.Storage）实现
//  用于游客模式演示：数据只存在当前设备，不能跨人共享。
// ============================================================
const { LIMITS } = require('../config');
const { createId } = require('../utils/format');

const VOTES_KEY = 'gv_votes';
const RECORDS_KEY = 'gv_records';
const VOTER_ID_KEY = 'gv_voter_id';

function readList(key) {
  try {
    const value = wx.getStorageSync(key);
    return Array.isArray(value) ? value : [];
  } catch (error) {
    console.error('[local-store] 读取 ' + key + ' 失败：', error);
    return [];
  }
}

function writeList(key, list) {
  try {
    wx.setStorageSync(key, list);
  } catch (error) {
    console.error('[local-store] 写入 ' + key + ' 失败：', error);
    throw new Error('本机存储写入失败，请清理存储空间后重试');
  }
}

function getVoterId() {
  const app = typeof getApp === 'function' ? getApp() : null;
  if (app && typeof app.getVoterId === 'function') {
    return app.getVoterId();
  }
  try {
    return wx.getStorageSync(VOTER_ID_KEY) || createId('u');
  } catch (error) {
    return createId('u');
  }
}

function normalizeText(value) {
  return String(value == null ? '' : value).trim();
}

function findDuplicatedOption(texts) {
  const seen = {};
  for (let index = 0; index < texts.length; index += 1) {
    if (seen[texts[index]]) {
      return texts[index];
    }
    seen[texts[index]] = true;
  }
  return '';
}

function indexOfVote(votes, id) {
  for (let index = 0; index < votes.length; index += 1) {
    if (votes[index].id === id) {
      return index;
    }
  }
  return -1;
}

// 把内部存储结构转换成页面直接可用的视图对象
function decorate(vote, records, voterId) {
  const myRecord = records.filter(function (record) {
    return record.voteId === vote.id && record.voterId === voterId;
  })[0] || null;
  const options = vote.options || [];
  const totalCount = options.reduce(function (sum, option) {
    return sum + (Number(option.count) || 0);
  }, 0);
  const closed = vote.status === 'closed';
  const expired = !!vote.deadline && vote.deadline <= Date.now();

  return {
    id: vote.id,
    title: vote.title,
    desc: vote.desc || '',
    options: options.map(function (option) {
      return { id: option.id, text: option.text, count: Number(option.count) || 0 };
    }),
    multiple: !!vote.multiple,
    maxChoices: vote.maxChoices || 1,
    anonymous: !!vote.anonymous,
    deadline: vote.deadline || null,
    creatorId: vote.creatorId,
    creatorName: vote.anonymous ? '匿名发起' : (vote.creatorName || '匿名发起'),
    createdAt: vote.createdAt,
    status: vote.status,
    totalCount,
    voterCount: Number(vote.voterCount) || 0,
    isExpired: closed || expired,
    isClosed: closed,
    hasVoted: !!myRecord,
    myOptionIds: myRecord ? myRecord.optionIds.slice() : [],
    isMine: vote.creatorId === voterId,
  };
}

// 以 records 为事实来源重算票数与参与人数，避免计数漂移
function recomputeCounts(vote, voteRecords) {
  const counts = {};
  voteRecords.forEach(function (record) {
    (record.optionIds || []).forEach(function (optionId) {
      counts[optionId] = (counts[optionId] || 0) + 1;
    });
  });
  return Object.assign({}, vote, {
    options: (vote.options || []).map(function (option) {
      return Object.assign({}, option, { count: counts[option.id] || 0 });
    }),
    voterCount: voteRecords.length,
  });
}

function listVotes() {
  const voterId = getVoterId();
  const records = readList(RECORDS_KEY);
  return readList(VOTES_KEY)
    .slice()
    .sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    })
    .map(function (vote) {
      return decorate(vote, records, voterId);
    });
}

function getVote(id) {
  const votes = readList(VOTES_KEY);
  const vote = votes[indexOfVote(votes, id)];
  if (!vote) {
    throw new Error('投票不存在或已被删除');
  }
  return decorate(vote, readList(RECORDS_KEY), getVoterId());
}

function createVote(input) {
  const data = input || {};
  const title = normalizeText(data.title);
  if (!title) {
    throw new Error('请填写投票标题');
  }
  if (title.length > LIMITS.TITLE_MAX_LENGTH) {
    throw new Error('标题不能超过 ' + LIMITS.TITLE_MAX_LENGTH + ' 个字');
  }

  const desc = normalizeText(data.desc);
  if (desc.length > LIMITS.DESC_MAX_LENGTH) {
    throw new Error('说明不能超过 ' + LIMITS.DESC_MAX_LENGTH + ' 个字');
  }

  const texts = (Array.isArray(data.options) ? data.options : [])
    .map(normalizeText)
    .filter(function (text) {
      return !!text;
    });
  if (texts.length < LIMITS.OPTION_MIN) {
    throw new Error('至少需要 ' + LIMITS.OPTION_MIN + ' 个选项');
  }
  if (texts.length > LIMITS.OPTION_MAX) {
    throw new Error('最多只能有 ' + LIMITS.OPTION_MAX + ' 个选项');
  }
  const duplicated = findDuplicatedOption(texts);
  if (duplicated) {
    throw new Error('选项「' + duplicated + '」重复了');
  }
  for (let index = 0; index < texts.length; index += 1) {
    if (texts[index].length > LIMITS.OPTION_MAX_LENGTH) {
      throw new Error('单个选项不能超过 ' + LIMITS.OPTION_MAX_LENGTH + ' 个字');
    }
  }

  const multiple = !!data.multiple;
  let maxChoices = 1;
  if (multiple) {
    const wanted = Number(data.maxChoices) || LIMITS.DEFAULT_MAX_CHOICES;
    maxChoices = Math.min(Math.max(wanted, 1), texts.length);
    if (maxChoices < 2) {
      throw new Error('多选投票的最多可选数至少为 2');
    }
  }

  const deadline = typeof data.deadline === 'number' && data.deadline > 0 ? data.deadline : null;
  if (deadline && deadline <= Date.now()) {
    throw new Error('截止时间必须晚于当前时间');
  }

  const voterId = getVoterId();
  const vote = {
    id: createId('v'),
    title,
    desc,
    options: texts.map(function (text, index) {
      return { id: 'o_' + (index + 1), text, count: 0 };
    }),
    multiple,
    maxChoices,
    anonymous: !!data.anonymous,
    deadline,
    creatorId: voterId,
    creatorName: normalizeText(data.creatorName).slice(0, 12),
    createdAt: Date.now(),
    status: 'open',
    voterCount: 0,
  };

  const votes = readList(VOTES_KEY);
  votes.unshift(vote);
  writeList(VOTES_KEY, votes);
  return decorate(vote, readList(RECORDS_KEY), voterId);
}

function submitVote(id, optionIds, voterName) {
  const votes = readList(VOTES_KEY);
  const index = indexOfVote(votes, id);
  if (index < 0) {
    throw new Error('投票不存在或已被删除');
  }

  const vote = votes[index];
  if (vote.status === 'closed') {
    throw new Error('投票已结束');
  }
  if (vote.deadline && vote.deadline <= Date.now()) {
    throw new Error('投票已截止');
  }

  const optionIdSet = {};
  (vote.options || []).forEach(function (option) {
    optionIdSet[option.id] = true;
  });
  const chosen = (Array.isArray(optionIds) ? optionIds : []).filter(function (optionId, position, list) {
    return optionIdSet[optionId] && list.indexOf(optionId) === position;
  });
  if (!chosen.length) {
    throw new Error('请先选择选项');
  }
  if (vote.multiple) {
    if (chosen.length > (vote.maxChoices || 1)) {
      throw new Error('最多只能选择 ' + (vote.maxChoices || 1) + ' 项');
    }
  } else if (chosen.length > 1) {
    throw new Error('这是单选投票，只能选择 1 项');
  }

  const voterId = getVoterId();
  const records = readList(RECORDS_KEY);
  const voted = records.some(function (record) {
    return record.voteId === id && record.voterId === voterId;
  });
  if (voted) {
    throw new Error('你已参与过该投票');
  }

  records.push({
    voteId: id,
    voterId,
    voterName: normalizeText(voterName).slice(0, 12),
    optionIds: chosen,
    createdAt: Date.now(),
  });
  writeList(RECORDS_KEY, records);

  const voteRecords = records.filter(function (record) {
    return record.voteId === id;
  });
  votes[index] = recomputeCounts(vote, voteRecords);
  writeList(VOTES_KEY, votes);

  return decorate(votes[index], records, voterId);
}

function closeVote(id) {
  const votes = readList(VOTES_KEY);
  const index = indexOfVote(votes, id);
  if (index < 0) {
    throw new Error('投票不存在或已被删除');
  }

  const voterId = getVoterId();
  if (votes[index].creatorId !== voterId) {
    throw new Error('只有发起人可以结束投票');
  }
  votes[index] = Object.assign({}, votes[index], { status: 'closed' });
  writeList(VOTES_KEY, votes);
  return decorate(votes[index], readList(RECORDS_KEY), voterId);
}

function myVotes() {
  const voterId = getVoterId();
  const records = readList(RECORDS_KEY);
  const joinedIds = {};
  records.forEach(function (record) {
    if (record.voterId === voterId) {
      joinedIds[record.voteId] = true;
    }
  });

  const created = [];
  const joined = [];
  readList(VOTES_KEY)
    .slice()
    .sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    })
    .forEach(function (vote) {
      const view = decorate(vote, records, voterId);
      if (vote.creatorId === voterId) {
        created.push(view);
      }
      if (joinedIds[vote.id]) {
        joined.push(view);
      }
    });

  return { created: created, joined: joined };
}

module.exports = {
  listVotes,
  getVote,
  createVote,
  submitVote,
  closeVote,
  myVotes,
};


