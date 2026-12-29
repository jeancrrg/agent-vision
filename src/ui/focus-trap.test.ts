import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { trapTab } from './focus-trap';

function mount(html: string): HTMLElement {
	const container: HTMLDivElement = document.createElement('div');
	container.innerHTML = html;
	document.body.append(container);
	return container;
}

function byId(id: string): HTMLElement {
	const element: HTMLElement | null = document.getElementById(id);
	if (!element) throw new Error(id);
	return element;
}

function press(container: HTMLElement, key: string, shiftKey: boolean = false): Mock<() => void> {
	const preventDefault: Mock<() => void> = vi.fn();
	trapTab(container, { key, shiftKey, preventDefault });
	return preventDefault;
}

describe('trapTab', () => {
	afterEach(() => {
		document.body.replaceChildren();
	});

	const three: string = '<button id="a">a</button><input id="b" /><textarea id="c"></textarea>';

	it.each(['Escape', 'Enter', 'ArrowDown'])('should ignore the %s key', (key: string) => {
		const container: HTMLElement = mount(three);
		byId('c').focus();

		expect(press(container, key)).not.toHaveBeenCalled();
		expect(byId('c')).toHaveFocus();
	});

	it('should wrap to the first element when Tab is pressed on the last', () => {
		const container: HTMLElement = mount(three);
		byId('c').focus();

		expect(press(container, 'Tab')).toHaveBeenCalledOnce();
		expect(byId('a')).toHaveFocus();
	});

	it('should wrap to the last element when Shift+Tab is pressed on the first', () => {
		const container: HTMLElement = mount(three);
		byId('a').focus();

		expect(press(container, 'Tab', true)).toHaveBeenCalledOnce();
		expect(byId('c')).toHaveFocus();
	});

	it.each([
		['a', false],
		['b', false],
		['b', true],
		['c', true],
	])(
		'should leave the move to the browser from %s when shift is %s',
		(id: string, shift: boolean) => {
			const container: HTMLElement = mount(three);
			byId(id).focus();

			expect(press(container, 'Tab', shift)).not.toHaveBeenCalled();
		},
	);

	it.each([
		[false, 'a'],
		[true, 'c'],
	])(
		'should bring focus inside when it is outside and shift is %s',
		(shift: boolean, expected: string) => {
			const container: HTMLElement = mount(three);
			mount('<button id="outside">fora</button>');
			byId('outside').focus();

			expect(press(container, 'Tab', shift)).toHaveBeenCalledOnce();
			expect(byId(expected)).toHaveFocus();
		},
	);

	it('should block Tab when the container has nothing focusable', () => {
		const container: HTMLElement = mount('<p>texto</p>');

		expect(press(container, 'Tab')).toHaveBeenCalledOnce();
	});

	it.each(['button', 'input', 'select', 'textarea'])(
		'should not count a disabled %s as the last stop',
		(tag: string) => {
			const container: HTMLElement = mount(
				'<button id="a">a</button><button id="b">b</button>',
			);
			const disabled: HTMLElement = document.createElement(tag);
			disabled.setAttribute('disabled', '');
			container.append(disabled);
			byId('b').focus();

			expect(press(container, 'Tab')).toHaveBeenCalledOnce();
			expect(byId('a')).toHaveFocus();
		},
	);

	it.each(['select', 'textarea'])('should count an enabled %s as a stop', (tag: string) => {
		const container: HTMLElement = mount(`<button id="a">a</button><${tag} id="z"></${tag}>`);
		byId('a').focus();

		expect(press(container, 'Tab', true)).toHaveBeenCalledOnce();
		expect(byId('z')).toHaveFocus();
	});

	it('should count an element with tabindex 0 as a stop', () => {
		const container: HTMLElement = mount(
			'<button id="a">a</button><div id="z" tabindex="0">z</div>',
		);
		byId('z').focus();

		expect(press(container, 'Tab')).toHaveBeenCalledOnce();
		expect(byId('a')).toHaveFocus();
	});

	it('should not count a generic element with tabindex -1 as a stop', () => {
		const container: HTMLElement = mount('<button id="a">a</button><div tabindex="-1">z</div>');
		byId('a').focus();

		expect(press(container, 'Tab')).toHaveBeenCalledOnce();
		expect(byId('a')).toHaveFocus();
	});

	it.each([
		['button', '<button id="a">a</button><button tabindex="-1">z</button>'],
		['link', '<a id="a" href="#a">a</a><a href="#z" tabindex="-1">z</a>'],
		['input', '<button id="a">a</button><input tabindex="-1" />'],
		['select', '<button id="a">a</button><select tabindex="-1"></select>'],
		['textarea', '<button id="a">a</button><textarea tabindex="-1"></textarea>'],
	])(
		'should not let Tab escape after the last tabbable element when a %s with tabindex -1 follows it',
		(_kind: string, html: string) => {
			const container: HTMLElement = mount(html);
			byId('a').focus();

			expect(press(container, 'Tab')).toHaveBeenCalledOnce();
			expect(byId('a')).toHaveFocus();
		},
	);

	it('should wrap Shift+Tab to the last tabbable element when a button with tabindex -1 is last in the DOM', () => {
		const container: HTMLElement = mount(
			'<button id="a">a</button><button id="b">b</button><button id="z" tabindex="-1">z</button>',
		);
		byId('a').focus();

		press(container, 'Tab', true);

		expect(byId('b')).toHaveFocus();
	});
});
