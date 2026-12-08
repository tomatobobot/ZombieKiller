import { FRONTIER_BIOMES } from './frontier-regions.js';
import { ENDGAME_BIOMES } from './endgame-maps.js';
import { TOUR_BIOMES } from './tour-maps.js';

const FIELDS = ['id','name','surface','roadBase','roadMid','roadEdgeA','roadEdgeB','roadStripe','laneColor','chevronColor','railColor','guideColor','lampColor','postColor','sunColor','skyTop','skyBottom','fogColor','scrollSpeed'];
const ROWS = [
  ['harbor','海港大桥','water','#1D273B','#2E3B55','#E63946','#F1FAEE','#F7C948','rgba(235, 245, 255, 0.72)','rgba(135, 215, 255, 0.2)','#AEBBD1','#0BF8FE','#8BF7FF','#4E6284','#FFF5E0','#163561','#7BB6E8','#4E82B4',0.14],
  ['sunset_canyon','落日峡谷','canyon','#2E2320','#463530','#FF7B00','#FFE4A3','#FFB703','rgba(255, 232, 195, 0.72)','rgba(255, 178, 82, 0.24)','#A88267','#FF9E1B','#FFD23F','#784E3B','#FFD6A5','#3B1E1A','#E0864B','#8E4D36',0.04],
  ['arctic_glacier','极地冰川','ice','#1A354D','#2A4E6D','#0BF8FE','#E2FCFF','#70E4FF','rgba(220, 252, 255, 0.78)','rgba(110, 231, 255, 0.28)','#CFE8F7','#6EE7FF','#B8F7FF','#6992B5','#E8FAFF','#071F33','#7AD8F7','#367EA3',0.06],
  ['neon_cyber','赛博夜都','cyber','#14122B','#211D42','#FF2A85','#0BF8FE','#B85CFF','rgba(11, 248, 254, 0.72)','rgba(255, 72, 196, 0.28)','#4B4480','#FF2A85','#0BF8FE','#2B2554','#E4C8FF','#0B102E','#4C2885','#2E1C5B',0.22],
  ['lava_foundry','熔岩炼狱','lava','#1F181A','#312527','#FF5E1A','#181416','#FF9E1B','rgba(255, 190, 120, 0.72)','rgba(255, 98, 28, 0.3)','#544649','#FF5E1A','#FF9E1B','#3D2E30','#FFC09F','#2E0B0E','#D6552A','#7A281A',0.1],
  ['desert_ruins','末日沙海','desert','#4A3C2A','#635139','#D99B26','#F5E1B8','#FFD23F','rgba(255, 240, 200, 0.72)','rgba(255, 210, 63, 0.24)','#B59B74','#FFD23F','#FFE899','#7D6648','#FFF0C2','#3C2A14','#E6B86A','#9E7740',0.05],
  ['toxic_swamp','生化禁区','acid','#19261E','#24382B','#6CFD0F','#151E17','#A6FF00','rgba(170, 255, 130, 0.72)','rgba(108, 253, 15, 0.26)','#486150','#6CFD0F','#9BFF4D','#2E4536','#D4FFB8','#0E2417','#4AA85A','#275938',0.08],
  ['orbital_deck','星穹轨道','space','#12192B','#1F2C4A','#00FFCC','#2D91FF','#0BF8FE','rgba(160, 245, 255, 0.78)','rgba(0, 255, 204, 0.28)','#7C93B8','#00FFCC','#0BF8FE','#374B73','#DCEEFF','#050817','#1F3A70','#0F1B3B',0.16]
];

const BIOMES = {
  ...FRONTIER_BIOMES,
  ...ENDGAME_BIOMES,
  ...TOUR_BIOMES,
  ...Object.fromEntries(ROWS.map(row => [row[0], Object.fromEntries(FIELDS.map((k, i) => [k, row[i]]))]))
};

export { BIOMES };
