export const ROUND = Object.freeze({ id: "pilot-01", version: "rubric-1", title: "机器人视频试跑", target: 3 });

export const types = {
  score: "单视频评分",
  compare: "视频比较",
  stages: "阶段成败"
};

const options = (rows) => rows.map(([value, label, detail]) => ({ value, label, detail }));

const physical = {
  id: "physics",
  label: "物理合理性",
  criterion: "只评画面中的接触、运动和物体连续性。",
  options: options([
    [1,"严重失真","多处严重违背物理，主要动作难以解释。"],
    [2,"关键异常","关键接触或运动明显不合理。"],
    [3,"局部异常","可清楚指出一处局部异常，主要过程仍可辨认。"],
    [4,"轻微异常","只有轻微但可定位的问题，对动作影响很小。"],
    [5,"未见异常","可见动作和物体变化都符合常理。"]
  ])
};

const goal = {
  id: "instruction",
  label: "指令完成度",
  criterion: "对照目标物体、操作和最终状态。",
  options: options([
    [1,"没有开始","未尝试目标任务，或画面与任务无关。"],
    [2,"明显偏离","有操作，但对象或关键步骤错误。"],
    [3,"部分完成","做对了一部分，未达到指定终态。"],
    [4,"基本完成","达到主要目标，缺一个非关键要求。"],
    [5,"完全完成","正确对象达到指定终态，全部要求满足。"]
  ])
};

const stageOptions = options([
  ["success","成功","能看到该阶段达到预期结果。"],
  ["failed","失败","尝试了该阶段，但未达到预期结果。"],
  ["na","不适用","因前序条件不满足，未进入该阶段。"]
]);

const stage = (id, label, criterion) => ({id, label, criterion, options:stageOptions});
const doneOptions = options([
  ["success","成功","所有必需步骤均有证据，且最终状态正确。"],
  ["failed","失败","至少一项必需条件未成立。"]
]);

export const taskText = "用夹爪把红色方块放进绿色托盘。";
export const expected = "结束时红方块留在托盘内，夹爪已松开。";
const view = (id, label = "正面") => ({id, label});
const episode = (id, ...views) => ({id, views});
const e1 = episode("e01",view("s01"));
const e2 = episode("e02",view("s02"));
const e3 = episode("e03",view("s03"));
const e4 = episode("e04",view("s04"));
const multi1 = episode("e05",view("s01"),view("s06","俯视"));
const multi2 = episode("e06",view("s04"),view("s07","俯视"));

export const compare = {
  id:"preference", label:"哪一局更完整地完成任务？",
  criterion:"逐局对照相同预期。完成度相同可选并列。"
};

const pack = (id, type, episodes, questions) => ({id, type, episodes, questions, source:"桌面机器人演示", prompt:taskText, expected});
const stages = [
  stage("grasp","阶段 1 · 抓取","夹爪实际夹住红方块，红方块离开台面。"),
  stage("move","阶段 2 · 搬运","夹持中的红方块移动到托盘上方。"),
  stage("release","阶段 3 · 放置","夹爪松开，红方块留在绿色托盘内。"),
  {id:"overall",label:"整局成败",criterion:expected,options:doneOptions}
];

export const TASKS = [
  pack("S-01","score",[e1],[physical,goal]),
  pack("S-02","score",[e2],[physical,goal]),
  pack("C-01","compare",[e1,e2],[compare]),
  pack("C-02","compare",[e3,e4],[compare]),
  pack("R-01","stages",[multi1],stages),
  pack("R-02","stages",[multi2],stages)
];

export const TRAINING = {
  id:"training",type:"training",episodes:[episode("practice",view("s05"))],prompt:taskText,expected,
  questions:[
    {id:"completion",label:"视频里，指令完成了吗？",criterion:"观察红方块最后的位置。",options:doneOptions},
    stage("practice_release","放置阶段怎么填？","先确认机器人是否进入放置阶段。")
  ],
  answer:{completion:"failed",practice_release:"na"}
};

export function questionOptions(question, order) {
  if (question.id !== "preference") return question.options;
  return [...order.map((id,index)=>({value:id,label:"视频 "+String.fromCharCode(65+index)})),{value:"tie",label:"并列"}];
}
