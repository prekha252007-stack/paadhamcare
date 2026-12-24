# Run in Colab (the same environment where the models were trained):
#   !pip install tf2onnx onnx onnxruntime
#   from google.colab import drive; drive.mount('/content/drive')
#   %run convert_to_onnx.py
#
# Rebuilds both U-Nets, loads the trained weights, exports to ONNX and checks
# that ONNX output matches Keras. Then (optionally) compares preprocessing modes
# on validation images so you can set PREPROCESS correctly on the service.
import os, glob
import numpy as np
import tensorflow as tf
import segmentation_models as sm
import tf2onnx
import onnxruntime as ort

BASE = '/content/drive/MyDrive/PaadhamCare_CNN'
OUT = os.path.join(BASE, 'onnx')
VAL_DIR = None   # e.g. '/content/.../val/images' ; masks in a sibling 'labels' folder
os.makedirs(OUT, exist_ok=True)

def build(classes, act):
    return sm.Unet('mobilenetv2', input_shape=(224, 224, 3), classes=classes, activation=act, encoder_weights=None)

specs = {
    'stage1': (1, 'sigmoid', f'{BASE}/models/stage1_best.weights.h5'),
    'stage2': (4, 'softmax', f'{BASE}/models/stage2_best.weights.h5'),
}
keras_models = {}
for name, (c, act, w) in specs.items():
    m = build(c, act)
    m.load_weights(w)
    keras_models[name] = m
    spec = (tf.TensorSpec((None, 224, 224, 3), tf.float32, name='input'),)
    path = f'{OUT}/{name}.onnx'
    tf2onnx.convert.from_keras(m, input_signature=spec, opset=13, output_path=path)
    sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    x = np.random.rand(2, 224, 224, 3).astype('float32')
    a = m.predict(x, verbose=0)
    b = sess.run(None, {sess.get_inputs()[0].name: x})[0]
    d = float(np.abs(a - b).max())
    print(f'{name}: max abs diff {d:.2e}', 'OK' if d < 1e-3 else 'MISMATCH - do not deploy')

# Optional: which preprocessing did training use? Compare Dice on val images.
if VAL_DIR:
    from PIL import Image
    imgs = sorted(glob.glob(VAL_DIR + '/*'))[:40]
    lab = VAL_DIR.replace('images', 'labels')
    for mode in ('unit', 'mnv2'):
        scores = []
        for p in imgs:
            im = np.asarray(Image.open(p).convert('RGB').resize((224, 224)), dtype='float32')
            x = (im / 255. if mode == 'unit' else im / 127.5 - 1.)[None]
            pred = keras_models['stage1'].predict(x, verbose=0)[0, ..., 0] > .5
            lp = os.path.join(lab, os.path.basename(p))
            if not os.path.exists(lp):
                continue
            gt = np.asarray(Image.open(lp).convert('L').resize((224, 224), Image.NEAREST)) > 0
            scores.append(2 * (pred & gt).sum() / max(pred.sum() + gt.sum(), 1))
        print(mode, 'mean Dice', np.mean(scores) if scores else 'n/a')
print('Set PREPROCESS on the inference service to the mode with the higher Dice.')
print('Also confirm tissue class order (0 bg,1 granulation,2 slough,3 eschar) against your training notebook.')
