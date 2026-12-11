// ============================================================
//  cloudfunctions/vote/index.js —— 群投票云函数
//  action: list / get / create / submit / close / myVotes
//  统一返回 { ok: true, data } 或 { ok: false, error }
// ============================================================
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;
const votesCollection = db.collection('votes');
const recordsCollection = db.collection('records');

// 云函数无法引用小程序端的 config.js，这里保留一份相同的 LIMITS 副本，修改时需同步
const LIMITS = {
  TITLE_MAX_LENGTH: 30,
  DESC_MAX_LENGTH: 120,
  OPTION_MIN: 2,
  OPTION_MAX: 10,
  OPTION_MAX_LENGTH: 20,
  DEFAULT_MAX_CHOICES: 2,
};

const MAX_QUERY = 100;

function ok(data) {
  return { ok: true, data: data };
}

function fail(message) {
  return { ok: false, error: message };
}

function normalizeText(value) {
  return String(value == null ? '' : value).trim();
}

// 内部文档 -> 页面视图对象（字段与 services/local-store.js 保持一致）
function decorate(vote, myOptionIds, openid) {
  const options = vote.options || [];
  const totalCount = options.reduce(function (sum, option) {
    return sum + (Number(option.count) || 0);
  }, 0);
  const closed = vote.status === 'closed';
  const expired = !!vote.deadline && vote.deadline <= Date.now();
  const hasVoted = Array.isArray(myOptionIds) && myOptionIds.length > 0;

  return {
    id: vote._id,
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
    totalCount: totalCount,
    voterCount: Number(vote.voterCount) || 0,
    isExpired: closed || expired,
    isClosed: closed,
    hasVoted: hasVoted,
    myOptionIds: hasVoted ? myOptionIds.slice() : [],
    isMine: vote.creatorId === openid,
  };
}

async function findVote(id) {
  try {
    const res = await votesCollection.doc(id).get();
    return res && res.data ? res.data : null;
  } catch (error) {
    return null;
  }
}

async function getMyRecord(voteId, openid) {
  const res = await recordsCollection
    .where({ voteId: voteId, voterId: openid })
    .limit(1)
    .get();
  return (res.data && res.data[0]) || null;
}

// records 是事实来源：每次提交后按 records 重算票数，避免计数漂移
async function recomputeCounts(voteId, vote) {
  const res = await recordsCollection.where({ voteId: voteId }).limit(1000).get();
  const records = res.data || [];
  const counts = {};
  records.forEach(function (record) {
    (record.optionIds || []).forEach(function (optionId) {
      counts[optionId] = (counts[optionId] || 0) + 1;
    });
  });
  const options = (vote.options || []).map(function (option) {
    return { id: option.id, text: option.text, count: counts[option.id] || 0 };
  });
  await votesCollection.doc(voteId).update({
    data: { options: options, voterCount: records.length },
  });
  return { options: options, voterCount: records.length };
}

async function handleList(openid) {
  const res = await votesCollection
    .orderBy('createdAt', 'desc')
    .limit(MAX_QUERY)
    .get();
  const votes = res.data || [];
  if (!votes.length) {
    return [];
  }

  const recordRes = await recordsCollection
    .where({ voterId: openid })
    .limit(MAX_QUERY)
    .get();
  const myOptionMap = {};
  (recordRes.data || []).forEach(function (record) {
    myOptionMap[record.voteId] = record.optionIds || [];
  });

  return votes.map(function (vote) {
    return decorate(vote, myOptionMap[vote._id] || [], openid);
  });
}

async function handleGet(payload, openid) {
  const id = normalizeText(payload.id);
  if (!id) {
    throw new Error('缺少投票 ID');
  }
  const vote = await findVote(id);
  if (!vote) {
    throw new Error('投票不存在或已被删除');
  }
  const record = await getMyRecord(id, openid);
  return decorate(vote, record ? record.optionIds : [], openid);
}

async function handleCreate(payload, openid) {
  const title = normalizeText(payload.title);
  if (!title) {
    throw new Error('请填写投票标题');
  }
  if (title.length > LIMITS.TITLE_MAX_LENGTH) {
    throw new Error('标题不能超过 ' + LIMITS.TITLE_MAX_LENGTH + ' 个字');
  }

  const desc = normalizeText(payload.desc);
  if (desc.length > LIMITS.DESC_MAX_LENGTH) {
    throw new Error('说明不能超过 ' + LIMITS.DESC_MAX_LENGTH + ' 个字');
  }

  const texts = (Array.isArray(payload.options) ? payload.options : [])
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

  const seen = {};
  texts.forEach(function (text) {
    if (seen[text]) {
      throw new Error('选项「' + text + '」重复了');
    }
    seen[text] = true;
    if (text.length > LIMITS.OPTION_MAX_LENGTH) {
      throw new Error('单个选项不能超过 ' + LIMITS.OPTION_MAX_LENGTH + ' 个字');
    }
  });

  const multiple = !!payload.multiple;
  let maxChoices = 1;
  if (multiple) {
    const wanted = Number(payload.maxChoices) || LIMITS.DEFAULT_MAX_CHOICES;
    maxChoices = Math.min(Math.max(wanted, 2), texts.length);
  }

  const deadline = typeof payload.deadline === 'number' && payload.deadline > 0 ? payload.deadline : null;
  if (deadline && deadline <= Date.now()) {
    throw new Error('截止时间必须晚于当前时间');
  }

  const doc = {
    title: title,
    desc: desc,
    options: texts.map(function (text, index) {
      return { id: 'o_' + (index + 1), text: text, count: 0 };
    }),
    multiple: multiple,
    maxChoices: maxChoices,
    anonymous: !!payload.anonymous,
    deadline: deadline,
    creatorId: openid,
    creatorName: normalizeText(payload.creatorName).slice(0, 12),
    createdAt: Date.now(),
    status: 'open',
    voterCount: 0,
  };

  const res = await votesCollection.add({ data: doc });
  return decorate(Object.assign({ _id: res._id }, doc), [], openid);
}

async function handleSubmit(payload, openid) {
  const id = normalizeText(payload.id);
  if (!id) {
    throw new Error('缺少投票 ID');
  }

  const vote = await findVote(id);
  if (!vote) {
    throw new Error('投票不存在或已被删除');
  }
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
  const raw = Array.isArray(payload.optionIds) ? payload.optionIds : [];
  const chosen = raw.filter(function (optionId, position) {
    return optionIdSet[optionId] && raw.indexOf(optionId) === position;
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

  const existing = await getMyRecord(id, openid);
  if (existing) {
    throw new Error('你已参与过该投票');
  }

  await recordsCollection.add({
    data: {
      voteId: id,
      voterId: openid,
      voterName: normalizeText(payload.voterName).slice(0, 12),
      optionIds: chosen,
      createdAt: Date.now(),
    },
  });

  const counts = await recomputeCounts(id, vote);
  const updated = Object.assign({}, vote, {
    options: counts.options,
    voterCount: counts.voterCount,
  });
  return decorate(updated, chosen, openid);
}

async function handleClose(payload, openid) {
  const id = normalizeText(payload.id);
  if (!id) {
    throw new Error('缺少投票 ID');
  }

  const vote = await findVote(id);
  if (!vote) {
    throw new Error('投票不存在或已被删除');
  }
  if (vote.creatorId !== openid) {
    throw new Error('只有发起人可以结束投票');
  }
  if (vote.status !== 'closed') {
    await votesCollection.doc(id).update({ data: { status: 'closed' } });
    vote.status = 'closed';
  }

  const record = await getMyRecord(id, openid);
  return decorate(vote, record ? record.optionIds : [], openid);
}

async function handleMyVotes(openid) {
  const createdRes = await votesCollection
    .where({ creatorId: openid })
    .orderBy('createdAt', 'desc')
    .limit(MAX_QUERY)
    .get();

  const recordRes = await recordsCollection
    .where({ voterId: openid })
    .limit(MAX_QUERY)
    .get();
  const records = recordRes.data || [];
  const myOptionMap = {};
  const joinedIds = [];
  records.forEach(function (record) {
    myOptionMap[record.voteId] = record.optionIds || [];
    if (joinedIds.indexOf(record.voteId) < 0) {
      joinedIds.push(record.voteId);
    }
  });

  let joinedVotes = [];
  if (joinedIds.length) {
    const joinedRes = await votesCollection
      .where({ _id: _.in(joinedIds) })
      .limit(MAX_QUERY)
      .get();
    joinedVotes = joinedRes.data || [];
  }

  function toView(vote) {
    return decorate(vote, myOptionMap[vote._id] || [], openid);
  }
  function sortByCreated(list) {
    return list.slice().sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  return {
    created: sortByCreated((createdRes.data || []).map(toView)),
    joined: sortByCreated(joinedVotes.map(toView)),
  };
}

exports.main = async function (event) {
  const payloadEvent = event || {};
  const action = payloadEvent.action;
  const payload = payloadEvent.payload || {};
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID || '';

  try {
    switch (action) {
      case 'list':
        return ok(await handleList(openid));
      case 'get':
        return ok(await handleGet(payload, openid));
      case 'create':
        return ok(await handleCreate(payload, openid));
      case 'submit':
        return ok(await handleSubmit(payload, openid));
      case 'close':
        return ok(await handleClose(payload, openid));
      case 'myVotes':
        return ok(await handleMyVotes(openid));
      default:
        return fail('未知的操作：' + String(action));
    }
  } catch (error) {
    console.error('[vote] ' + String(action) + ' 失败：', error);
    return fail((error && error.message) || '服务异常，请稍后重试');
  }
};
