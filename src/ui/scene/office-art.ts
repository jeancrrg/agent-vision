import board from '../assets/office/board.svg';
import bookshelf from '../assets/office/bookshelf.svg';
import chair from '../assets/office/chair.svg';
import chargingPad from '../assets/office/charging-pad.svg';
import clock from '../assets/office/clock.svg';
import cooler from '../assets/office/cooler.svg';
import counter from '../assets/office/counter.svg';
import desk from '../assets/office/desk.svg';
import door from '../assets/office/door.svg';
import floorMeeting from '../assets/office/floor-meeting.svg';
import floorOffice from '../assets/office/floor-office.svg';
import floorWood from '../assets/office/floor-wood.svg';
import fridge from '../assets/office/fridge.svg';
import glassColumn from '../assets/office/glass-column.svg';
import glassRow from '../assets/office/glass-row.svg';
import meetingTable from '../assets/office/meeting-table.svg';
import plant from '../assets/office/plant.svg';
import printer from '../assets/office/printer.svg';
import robotOff from '../assets/office/robot-off.svg';
import rugLounge from '../assets/office/rug-lounge.svg';
import rugMeeting from '../assets/office/rug-meeting.svg';
import sofa from '../assets/office/sofa.svg';
import wall from '../assets/office/wall.svg';
import windowFrame from '../assets/office/window.svg';
import type { ArtName } from './office-map';

const SOURCES: Readonly<Record<ArtName, string>> = {
	board,
	bookshelf,
	chair,
	chargingPad,
	clock,
	cooler,
	counter,
	desk,
	door,
	floorMeeting,
	floorOffice,
	floorWood,
	fridge,
	glassColumn,
	glassRow,
	meetingTable,
	plant,
	printer,
	robotOff,
	rugLounge,
	rugMeeting,
	sofa,
	wall,
	window: windowFrame,
};

export type OfficeArt = ReadonlyMap<ArtName, HTMLImageElement>;

function isArtName(name: string): name is ArtName {
	return name in SOURCES;
}

function loadImage(name: ArtName): Promise<[ArtName, HTMLImageElement]> {
	return new Promise(
		(
			resolve: (entry: [ArtName, HTMLImageElement]) => void,
			reject: (reason: Error) => void,
		): void => {
			const image: HTMLImageElement = new Image();
			image.onload = (): void => resolve([name, image]);
			image.onerror = (): void => reject(new Error(name));
			image.src = SOURCES[name];
		},
	);
}

export async function loadOfficeArt(): Promise<OfficeArt> {
	return new Map(await Promise.all(Object.keys(SOURCES).filter(isArtName).map(loadImage)));
}
