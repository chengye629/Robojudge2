import { t as msg } from "./i18n.js?v=8";

export const ROUND = Object.freeze({ id: "pilot-01", version: "rubric-1", title: msg("Robojudge2 试跑"), target: 3 });

export const types = {
  score: msg("单视频"),
  compare: msg("视频比较")
};

export const taskQueue = task => ["stages","qa"].includes(task?.type)?"score":task?.type;

const options = (rows) => rows.map(([value, label, detail]) => ({ value, label, detail }));

export const SCORE_RUBRIC = "robojudge-pa-ia-v1";
export const SUBSCORE_OPTIONS = [
  {value:0, label:msg("不符合")},
  {value:1, label:msg("部分符合")},
  {value:2, label:msg("符合")}
];
const diagnostics = (rows) => rows.map(([id, label, criterion]) => ({ id, label, criterion }));

const physical = {
  id: "physics",
  label: msg("物理合理性"),
  criterion: msg("只看视频，判断操作主体、场景和物体、接触与运动是否合理。"),
  options: options([
    [1,msg("全程严重异常"),msg("严重的物理错误贯穿整段视频。")],
    [2,msg("有严重异常"),msg("出现严重物理错误，例如抓取时夹爪明显穿过物体。")],
    [3,msg("局部明显异常"),msg("部分片段有明显的物理异常。")],
    [4,msg("仅有轻微异常"),msg("只有轻微的物理异常，例如夹爪边缘短暂变形，关键动作仍符合物理。")],
    [5,msg("无可见异常"),msg("整段视频中没有可见的物理违规。")]
  ]),
  diagnostics: diagnostics([
    ["agent_integrity",msg("操作主体完整性"),msg("手、机械臂或夹爪保持结构完整，没有明显变形或部件增减。")],
    ["scene_object_consistency",msg("场景与物体一致性"),msg("背景和物体前后一致，没有闪烁、瞬移、变形或突然出现和消失。")],
    ["interaction_realism",msg("交互真实性"),msg("抓取有接触和支撑，无穿透，物体运动符合重力和惯性。")]
  ])
};

const goal = {
  id: "instruction",
  label: msg("指令完成度"),
  criterion: msg("对照指令和视频首帧，核对操作主体、目标物体和最终结果。"),
  options: options([
    [1,msg("没做这件事"),msg("没开始做指令里的事，或完全做了别的事。")],
    [2,msg("重大偏差"),msg("做了相关动作，但用错物体或明显偏离指令。")],
    [3,msg("部分完成"),msg("只完成了一部分要求。")],
    [4,msg("差一个小细节"),msg("主要目标做到了，只漏了非关键要求。")],
    [5,msg("做成了"),msg("东西、动作和最后状态都符合指令。")]
  ]),
  diagnostics: diagnostics([
    ["agent_match",msg("操作主体匹配"),msg("执行动作的是视频首帧中的同一只手或机械臂。")],
    ["object_correctness",msg("目标物体正确"),msg("实际操作了指令指定的物体。")],
    ["goal_completion",msg("目标达成"),msg("片尾能看到指令要求的最终状态。")]
  ])
};

export function missingSubscores(question, answer) {
  return (question.diagnostics??[]).filter(item=>
    !SUBSCORE_OPTIONS.some(option=>option.value===answer?.subscores?.[item.id])).length;
}

export function axisComplete(question, answer) {
  return question.options.some(option=>String(option.value)===String(answer?.value)) &&
    Boolean(answer?.reason?.trim()) && missingSubscores(question,answer)===0;
}

export function subscoreSummary(question, answer) {
  return (question?.diagnostics??[]).filter(item=>
    SUBSCORE_OPTIONS.some(option=>option.value===answer?.subscores?.[item.id]))
    .map(item=>item.label+" "+answer.subscores[item.id]).join(" · ");
}

const stageOptions = options([
  ["success",msg("成功"),msg("这一步做成了。")],
  ["failed",msg("失败"),msg("做了这一步，但没做成。")],
  ["na",msg("不适用"),msg("视频里没做到这一步。")]
]);

const stage = (id, label, criterion) => ({id, label, criterion, options:stageOptions});
const doneOptions = options([
  ["success",msg("成功"),msg("所有必需步骤均有证据，且最终状态正确。")],
  ["failed",msg("失败"),msg("至少一项必需条件未成立。")]
]);

export const taskText = msg("用夹爪把红色方块放进绿色托盘。");
export const expected = msg("结束时红方块留在托盘内，夹爪已松开。");
const view = (id, label = msg("正面")) => ({id, label});
const episode = (id, ...views) => ({id, views});
const e1 = episode("e01",view("s01"));
const e2 = episode("e02",view("s02"));
const e3 = episode("e03",view("s03"));
const e4 = episode("e04",view("s04"));
const multi1 = episode("e05",view("s01"),view("s06",msg("俯视")));
const multi2 = episode("e06",view("s04"),view("s07",msg("俯视")));

export const compare = {
  id:"preference", label:msg("哪一局更完整地完成任务？"),
  criterion:msg("只比这件事做得怎么样。结果一样就选并列。")
};

const pack = (id, type, episodes, questions) => ({id, type, episodes, questions, source:msg("桌面机器人演示"), prompt:taskText, expected});
const stages = [
  stage("grasp",msg("阶段 1 · 抓取"),msg("夹爪实际夹住红方块，红方块离开台面。")),
  stage("move",msg("阶段 2 · 搬运"),msg("夹持中的红方块移动到托盘上方。")),
  stage("release",msg("阶段 3 · 放置"),msg("夹爪松开，红方块留在绿色托盘内。")),
  {id:"overall",label:msg("整局成败"),criterion:expected,options:doneOptions}
];
const firstFailure = {
  id:"qa_first_failure",kind:"qa",
  label:msg("最早在哪一步没做成？"),
  criterion:msg("按抓取、搬运、放置的顺序判断。机器人没开始就选「未开始」。"),
  wholeClipAnswers:["not_started"],
  options:options([
    ["not_started",msg("未开始")],["grasp",msg("没抓起来")],
    ["move",msg("搬运失败")],["release",msg("放置失败")],["complete",msg("都做成了")]
  ])
};
const compareGoal = {
  id:"qa_compare_goal",kind:"qa",choiceMode:"episodes",
  label:msg("哪一局把红方块放进了托盘？"),
  criterion:msg("看结尾红方块的位置和夹爪。两局结果相同就选「并列」。")
};

export const TASKS = [
  pack("S-01","score",[e1],[physical,goal]),
  pack("S-02","score",[e2],[physical,goal]),
  pack("C-01","compare",[e1,e2],[compare]),
  pack("C-02","compare",[e3,e4],[compare]),
  pack("R-01","stages",[multi1],stages),
  pack("R-02","stages",[multi2],stages),
  pack("Q-01","qa",[multi2],[firstFailure]),
  pack("Q-02","compare",[e1,e2],[compareGoal])
];

export const TRAINING = {
  id:"training",type:"training",episodes:[episode("practice",view("s05"))],prompt:taskText,expected,
  questions:[
    {id:"completion",label:msg("视频里，指令完成了吗？"),criterion:msg("观察红方块最后的位置。"),options:doneOptions},
    stage("practice_release",msg("放置阶段怎么填？"),msg("先确认机器人是否进入放置阶段。"))
  ],
  answer:{completion:"failed",practice_release:"na"}
};

export function questionOptions(question, order) {
  if (question.id !== "preference" && question.choiceMode!=="episodes") return question.options;
  return [...order.map((id,index)=>({value:id,label:msg("视频 ")+String.fromCharCode(65+index)})),{value:"tie",label:msg("并列")}];
}

export const issueCategories = Object.freeze({
  playback:msg("视频无法观看"),
  hidden:msg("关键画面不可见"),
  unclear:msg("题目有歧义"),
  sync:msg("视角不同步")
});

export function issueText(record) {
  const label=issueCategories[record.reportCategory];
  return label ? label+" · "+record.report : record.report;
}
