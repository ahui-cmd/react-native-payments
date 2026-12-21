/**
 * MIT License
 *
 * Copyright (C) 2026 Huawei Device Co., Ltd.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

const {loadPlatform} = require('../helpers/load-platform');

describe('ApplePayButton', () => {
  it('is not available on HarmonyOS', () => {
    const {ApplePayButton, reactNative} = loadPlatform('harmony');
    const button = new ApplePayButton({style: 'black', type: 'buy', onPress: jest.fn()});

    expect(() => button.render()).toThrow('NotSupportedError: ApplePayButton is only available on iOS.');
    expect(reactNative.requireNativeComponent).not.toHaveBeenCalled();
  });

  it('renders the native PKPaymentButton on iOS', () => {
    const {ApplePayButton, reactNative} = loadPlatform('ios', {requireNativeComponent: jest.fn(name => name)});
    const onPress = jest.fn();
    const button = new ApplePayButton({
      style: 'whiteOutline',
      type: 'buy',
      onPress,
      width: 300,
      height: 50,
      cornerRadius: 8,
    });

    expect(reactNative.requireNativeComponent).toHaveBeenCalledWith('PKPaymentButton', null, {
      nativeOnly: {onPress: true},
    });
    expect(button.render()).toEqual({
      type: 'PKPaymentButton',
      props: {buttonStyle: 'whiteOutline', buttonType: 'buy', onPress, width: 300, height: 50, cornerRadius: 8},
    });
  });
});
