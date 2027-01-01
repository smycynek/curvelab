import { createSignal, onMount, Show, type Component } from 'solid-js';
import { Point } from './Point';
import { Color } from './color';
import { Logger, toggleLog } from './Logger';
import {
  cartesianAdjust,
  drawCurvePointCartSegments,
  drawEndPoints,
  drawGridAndAxes,
  drawSamplePoint,
  drawTangentHandles,
  getCanvas,
  getContext,
  getDrawConfig,
  getScale,
} from './drawUtil';
import {
  getLinearTangents,
  getMousePos,
  getTouchPos,
  matrixToRowArrays,
  near,
  round2f,
} from './utility';

import {
  blendSolve,
  hermiteBasis4x4,
  hermiteConstraint4x4,
  matrixSolve,
  reverseControlPoints,
  subsetControlPoints,
} from './hermite';
import { BlendFunctionIllustrationData } from './BlendFunctionIllustrationData';
import { MatrixIllustrationData } from './MatrixIllustrationData';
import { Vector } from './Vector';
import { Matrix } from './Matrix';
import { version } from './version';

const App: Component = () => {
  const [uSampleI, setUSampleI] = createSignal(0.25);
  const [uSampleJ, setUSampleJ] = createSignal(0.75);
  const [basisData, setBasisData] = createSignal<number[][]>([]);
  const [constraintData, setConstraintData] = createSignal<number[][]>([]);
  const [matrixIllustrationDataI, setMatrixIllustrationDataI] =
    createSignal<MatrixIllustrationData>(new MatrixIllustrationData());
  const [matrixIllustrationDataJ, setMatrixIllustrationDataJ] =
    createSignal<MatrixIllustrationData>(new MatrixIllustrationData());
  const [blendFunctionIllustrationDataI, setBlendFunctionIllustrationDataI] =
    createSignal<BlendFunctionIllustrationData>(new BlendFunctionIllustrationData());
  const [blendFunctionIllustrationDataJ, setBlendFunctionIllustrationDataJ] =
    createSignal<BlendFunctionIllustrationData>(new BlendFunctionIllustrationData());

  const [flip, setFlip] = createSignal(false);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [height, setHeight] = createSignal(0);
  const [canvasWidth, setCanvasWidth] = createSignal(0);
  const [useBlendingFunctions, setUseBlendingFunctions] = createSignal(true);
  const [pointIndex, setPointIndex] = createSignal(-1);
  const [margin, setMargin] = createSignal(false);
  const standardPoints = [new Point(-6, -4), new Point(4, 1), new Point(2, 3), new Point(4, 5)];

  const [points, setPoints] = createSignal([...standardPoints]);
  const [lineMode, setLineMode] = createSignal(false);

  const toggleMargin = () => {
    setMargin(!margin());
  };

  const init = async () => {
    if (getContext()) {
      getContext()?.clearRect(0, 0, getCanvas().width, getCanvas().height);
    }

    resizeCanvas();
    drawGridAndAxes();
    drawAllEntities();
  };

  const resizeCanvas = () => {
    const reducedHeight = window.innerHeight * 0.6;
    const roundedHeight = reducedHeight - (reducedHeight % 50);
    const reducedWidth = window.innerWidth * 0.85;
    const roundedWidth = reducedWidth - (reducedWidth % 50);

    const chosenWidth = roundedWidth > roundedHeight ? roundedHeight : roundedWidth;

    getCanvas().width = chosenWidth;
    const scale = getScale();
    // Vertical span runs from y=-6 to y=6 grid points.
    getCanvas().height = 12 * scale;

    setHeight(getCanvas().height);
    setCanvasWidth(getCanvas().width);
  };

  const drawAllEntities = () => {
    const ctx = getContext();
    ctx?.clearRect(0, 0, getCanvas().width, getCanvas().height);
    drawGridAndAxes();

    const p0 = points()[0];
    const p1 = points()[1];
    const tangent0Handle = points()[2];
    const tangent1Handle = points()[3];

    const config = getDrawConfig(Color.black, 1.0, true);
    config.solid = false;

    const tangent0 = Vector.fromTriple(tangent0Handle.subtract(p0));
    const tangent1 = Vector.fromTriple(tangent1Handle.subtract(p1));

    // Draw the curve using blending functions or a matrix solve
    if (useBlendingFunctions()) {
      const splineBlendedI = blendSolve(p0, p1, tangent0, tangent1, uSampleI());
      drawCurvePointCartSegments(splineBlendedI[0], getDrawConfig(Color.black, 2.0, true));
      setBlendFunctionIllustrationDataI(splineBlendedI[1]);
      const evalPointI = splineBlendedI[1]?.evalAtU ?? new Point(0, 0);

      const splineBlendedJ = blendSolve(p0, p1, tangent0, tangent1, uSampleJ());
      setBlendFunctionIllustrationDataJ(splineBlendedJ[1]);
      const evalPointJ = splineBlendedJ[1]?.evalAtU ?? new Point(0, 0);

      // Draw the sample points at u_i (red) and u_j (gold)
      drawSamplePoint(evalPointI.x, evalPointI.y, Color.red);
      drawSamplePoint(evalPointJ.x, evalPointJ.y, Color.gold);
    } else {
      const splineMatrixI = matrixSolve(p0, p1, tangent0, tangent1, uSampleI());
      setMatrixIllustrationDataI(splineMatrixI[1]);
      drawCurvePointCartSegments(splineMatrixI[0], getDrawConfig(Color.purple, 2.0, true));
      const evalPointI = splineMatrixI[1]?.evalAtU ?? new Point(0, 0);

      const splineMatrixJ = matrixSolve(p0, p1, tangent0, tangent1, uSampleJ());
      setMatrixIllustrationDataJ(splineMatrixJ[1]);
      const evalPointJ = splineMatrixJ[1]?.evalAtU ?? new Point(0, 0);

      // Draw the sample points at u_i (red) and u_j (gold)
      drawSamplePoint(evalPointI.x, evalPointI.y, Color.red);
      drawSamplePoint(evalPointJ.x, evalPointJ.y, Color.gold);
    }

    // Draw control points after the curve
    drawEndPoints(p0, p1);

    let tanWidth = 2.0;
    let isSolid = false;
    let color0 = Color.darkgreen;
    let color1 = Color.blue;
    let length = 28;
    if (lineMode()) {
      tanWidth = 8.0;
      isSolid = true;
      color0 = Color.transGreen;
      color1 = Color.transBlue;
      length = 56;
    }
    const tangent0LineConfig = getDrawConfig(color0, tanWidth, isSolid);

    const tangent1LineConfig = getDrawConfig(color1, tanWidth, isSolid);

    drawCurvePointCartSegments([p0, tangent0Handle], tangent0LineConfig);
    drawCurvePointCartSegments([p1, tangent1Handle], tangent1LineConfig);

    drawTangentHandles(tangent0Handle, tangent1Handle, tangent0, tangent1, color0, color1, length);
  };

  const pointIndexAdjust = (pos: Point) => {
    const pointAdj = cartesianAdjust(pos);
    setPointIndex(-1);
    for (let idx = 0; idx < points().length; idx++) {
      const p = points()[idx];
      if (near(pointAdj, p) && pointIndex() !== idx) {
        setPointIndex(idx);
        break;
      }
    }

    drawAllEntities();
  };

  const moveHandler = (pt: Point) => {
    if (pointIndex() == -1) {
      return;
    }
    const newPoints = [...points()];
    newPoints[pointIndex()] = cartesianAdjust(pt);
    if (lineMode()) {
      const tangents = getLinearTangents(newPoints[0], newPoints[1]);
      setPoints([newPoints[0], newPoints[1], tangents[0], tangents[1]]);
    } else {
      setPoints(newPoints);
    }
    drawAllEntities();
  };

  const contextMenuHandler = (e: MouseEvent) => {
    e.preventDefault();
  };

  const resetButtonHandler = () => {
    setPoints([...standardPoints]);
    setUSampleI(0.5);
    setUSampleJ(0.8);
    setFlip(false);
    setUseBlendingFunctions(true);
    drawAllEntities();
  };

  const toggleBlendingFunctionsHandler = () => {
    setUseBlendingFunctions(!useBlendingFunctions());
    drawAllEntities();
  };

  const toggleFlipHandler = () => {
    setPoints(reverseControlPoints(points()));
    setFlip(!flip());
    drawAllEntities();
  };

  const subdivideButtonHandler = () => {
    if (uSampleI() === uSampleJ()) {
      Logger.warn('u_i and u_j must differ to subdivide');
      return;
    }
    setPoints(subsetControlPoints(points(), uSampleI(), uSampleJ()));
    setUSampleI(0);
    setUSampleJ(1);
    drawAllEntities();
  };

  const lineModeButtonHandler = () => {
    if (!lineMode()) {
      // Initially set tangents to be inline with endpoints;
      const tangents = getLinearTangents(points()[0], points()[1]);
      setPoints([points()[0], points()[1], tangents[0], tangents[1]]);
    }
    setLineMode(!lineMode());
    drawAllEntities();
  };

  const normalizeButtonHandler = () => {
    const p0 = points()[0];
    const p1 = points()[1];
    const tangent0Handle = points()[2];
    const tangent1Handle = points()[3];

    const tangent0 = Vector.fromTriple(tangent0Handle.subtract(p0));
    const tangent1 = Vector.fromTriple(tangent1Handle.subtract(p1));

    // Normalize the tangents to have magnitude 1
    const normalizedTangent0 = tangent0.normalize();
    const normalizedTangent1 = tangent1.normalize();
    // Update the tangent handles based on the normalized tangents
    const newTangent0Handle = p0.add(normalizedTangent0);
    const newTangent1Handle = p1.add(normalizedTangent1);
    setPoints([p0, p1, newTangent0Handle as Point, newTangent1Handle as Point]);
    drawAllEntities();
  };

  const mouseUpHandler = async () => {
    setPointIndex(-1);
  };

  const mouseDownHandler = (data: MouseEvent) => {
    const pos = getMousePos(getCanvas(), data);
    pointIndexAdjust(pos);
  };

  const mouseMoveHandler = (data: MouseEvent) => {
    const pt = getMousePos(getCanvas(), data);
    moveHandler(pt);
    Logger.trace(points().length + ' points');
    Logger.trace('Point index: ' + pointIndex() + '  x: ' + pt.x + '  y: ' + pt.y);
  };

  const touchEndHandler = async () => {
    setPointIndex(-1);
  };

  const touchStartHandler = (data: TouchEvent) => {
    const pos = getTouchPos(getCanvas(), data.touches[0]);
    pointIndexAdjust(pos);
  };

  const touchMoveHandler = (data: TouchEvent) => {
    const pos = getTouchPos(getCanvas(), data.touches[0]);
    if (pos.x > 0 && pos.x < getCanvas().width && pos.y > 0 && pos.y < getCanvas().height) {
      moveHandler(pos);
    }
  };

  onMount(() => {
    init();
    setBasisData(matrixToRowArrays(hermiteBasis4x4));
    setConstraintData(matrixToRowArrays(hermiteConstraint4x4));
  });

  return (
    <div onMouseUp={mouseUpHandler}>
      <header
        onClick={[toggleMargin, null]}
        classList={{ header: true, wide: margin(), normal: !margin() }}
      >
        <h1
          class="title"
          title="Toggle Log"
          onClick={(e) => {
            e.stopPropagation();
            toggleLog();
          }}
        >
          Hermite Fun
        </h1>
        <details class="info-details" style={{ width: `${canvasWidth() * 1.1}px` }}>
          <summary class="offset" onClick={(e) => e.stopPropagation()}>
            {lineMode()
              ? 'Drag endpoints to shape the line'
              : 'Drag endpoints and tangents to shape the curve.'}
          </summary>
          Drag the
          <span class="red inline datageneral">u_i</span> and{' '}
          <span class="gold inline datageneral">u_j</span> sliders to choose two sample
          u-parameters. Expand the sections below to see intermediate calculations for the{' '}
          <span class="datageneral inline">u_i</span> value and the plotted output points{' '}
          <span class="red inline">{'\u25CF'}</span>
          <span class="gold inline">{'\u25CF'}</span>. Click the{' '}
          <span class="larger">{'\u27f3'}</span> button to reverse the curve direction. Click{' '}
          <span class="strong inline">Subdivide</span> to replace the curve with just the piece
          between <span class="red inline datageneral">u_i</span> and{' '}
          <span class="gold inline datageneral">u_j</span>, reparameterized to run from{' '}
          <span class="datageneral inline">0</span> to <span class="datageneral inline">1</span>.
          Note that in <span class="strong inline">line mode</span>, the tangents are locked to be
          inline with the start and endpoints, so you can only drag the endpoints. I added this to
          show that you can use a cubic hermite to represent both lines and curves, so you have one
          model for both geometry types. In practice, all the cubic calculations cancel out when the
          tangents are aligned, so it's a much faster operation.
        </details>
      </header>
      <header class="header">
        <canvas
          title="Drag points here.  Like I said, hours of fun."
          onMouseDown={mouseDownHandler}
          onMouseMove={mouseMoveHandler}
          onTouchStart={touchStartHandler}
          onTouchEnd={touchEndHandler}
          onTouchMove={touchMoveHandler}
          class="point-canvas"
          onContextMenu={contextMenuHandler}
          id="main-canvas"
        ></canvas>
        <div class="content" style={{ width: `${canvasWidth() * 1.1}px` }}>
          <div class="button-row">
            <div>
              <button
                title="Reset points to default starting positions"
                onClick={resetButtonHandler}
                class="action-button action-reset"
              >
                Reset
              </button>
            </div>
            <div>
              <button
                class="action-button action-switch"
                title="Toggle blend vs matrix evaluation"

                style={{
                  'background-color': useBlendingFunctions() ? 'aliceblue' : 'lightgrey',
                }}

                onClick={toggleBlendingFunctionsHandler}
              >
                {useBlendingFunctions() ? 'Use Matrix' : 'Use Blend'}
              </button>
            </div>

            <div>
              <button
                class="action-button action-reverse"
                title="Reverse parameterization"

                style={{
                  'background-color': flip() ? 'lightgrey' : 'aliceblue',
                }}

                onClick={toggleFlipHandler}
              >
                <span class="larger">{'\u27f3'}</span>
              </button>
            </div>

            <div>
              <button
                disabled={uSampleI() === uSampleJ() || Math.abs(uSampleI() - uSampleJ()) === 1}
                class="action-button action-subdivide"
                title="Reparameterize to a new curve between u_i and u_j"
                onClick={subdivideButtonHandler}
              >
                Subdivide
              </button>
            </div>

            <div>
              <button
                class="action-button action-line"
                title="Line mode -- draw a straight line with a hermite curve. Seems odd, but can be useful."
                onClick={lineModeButtonHandler}
              >
                {lineMode() ? 'Use Curve Mode' : 'Use Line Mode'}
              </button>
            </div>

            <div>
              <button
                class="action-button action-normalize"
                title="Set tangent magnitudes to 1"
                onClick={normalizeButtonHandler}
              >
                Normalize tangents
              </button>
            </div>
          </div>

          <details open>
            <summary>
              {' '}
              <span class="datageneral inline">u</span> values
            </summary>
            <table class="table-indent">
              <tbody>
                <tr>
                  <td class="datageneral">
                    {' '}
                    <span class="inline strong red aligned datageneral">
                      u_i = {round2f(uSampleI())}
                    </span>
                    <input
                      class="aligned red"
                      type="range"
                      id="uSampleControl"
                      name="uSampleControlItem"
                      min="0"
                      max="1"
                      value={uSampleI()}
                      onInput={(e) => {
                        setUSampleI(Number(e.currentTarget.value));
                        drawAllEntities();
                      }}
                      step=".01"
                    />
                  </td>
                </tr>
                <tr>
                  <td class="datageneral">
                    {' '}
                    <span class="inline strong gold aligned datageneral">
                      u_j = {round2f(uSampleJ())}
                    </span>
                    <input
                      class="aligned gold"
                      type="range"
                      id="uSampleJControl"
                      name="uSampleJControlItem"
                      min="0"
                      max="1"
                      value={uSampleJ()}
                      onInput={(e) => {
                        setUSampleJ(Number(e.currentTarget.value));
                        drawAllEntities();
                      }}
                      step=".01"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </details>
          <details>
            <summary>Control Points</summary>
            <table class="datageneral table-indent">
              <tbody>
                <tr>
                  <td>start (p00)</td>
                  <td>
                    <span>
                      [{round2f(points()[0].x)}, {round2f(points()[0].y)}]
                    </span>
                  </td>
                </tr>
                <tr>
                  <td>end (p01)</td>
                  <td>
                    <span>
                      [{round2f(points()[1].x)}, {round2f(points()[1].y)}]
                    </span>
                  </td>
                </tr>

                <tr class="green">
                  <td>tangent 0 (p10)</td>
                  <td>
                    <span>
                      [{round2f(points()[2].x - points()[0].x)},{' '}
                      {round2f(points()[2].y - points()[0].y)}]
                    </span>
                  </td>
                </tr>

                <tr class="blue">
                  <td>tangent 1 (p11)</td>
                  <td>
                    <span>
                      [{round2f(points()[3].x - points()[1].x)},{' '}
                      {round2f(points()[3].y - points()[1].y)}]
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </details>

          <details>
            <summary>Matrices</summary>
            <div class="matrix-row table-indent">
              <Matrix
                caption={() => ['Constraint', 'rows: h00, h01, h10, h11']}
                data={constraintData}
                setData={setConstraintData}
              ></Matrix>
              <Matrix
                caption={() => ['Basis', 'inv(C)']}
                data={basisData}
                setData={setBasisData}
              ></Matrix>
            </div>
          </details>
          <Show when={useBlendingFunctions()}>
            <details>
              <summary>Blending functions</summary>
              <table class="table-indent">
                <caption class="strong">Coefficient = Basis Columns</caption>
                <tbody>
                  <tr>
                    <td class="datageneral">h00</td>
                    <td class="datageneral">{blendFunctionIllustrationDataI().h00}</td>
                  </tr>
                  <tr>
                    <td class="datageneral">h01</td>
                    <td class="datageneral">{blendFunctionIllustrationDataI().h01}</td>
                  </tr>
                  <tr>
                    <td class="datageneral">h10</td>
                    <td class="datageneral">{blendFunctionIllustrationDataI().h10}</td>
                  </tr>
                  <tr>
                    <td class="datageneral">h11</td>
                    <td class="datageneral">{blendFunctionIllustrationDataI().h11}</td>
                  </tr>
                </tbody>
              </table>
            </details>
            <details open>
              <summary>
                Blend calculations at
                <span class="red strong inline datageneral">
                  u_i = {round2f(blendFunctionIllustrationDataI().uSample)}
                </span>
              </summary>
              <div>
                <details>
                  <summary>Blend functions</summary>
                  <table class="table-indent">
                    <tbody>
                      <tr>
                        <td class="datageneral">
                          h00({round2f(blendFunctionIllustrationDataI().uSample)})
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h00Sample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h01({round2f(blendFunctionIllustrationDataI().uSample)})
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h01Sample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h10({round2f(blendFunctionIllustrationDataI().uSample)})
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h10Sample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h11({round2f(blendFunctionIllustrationDataI().uSample)})
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h11Sample)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </details>
                <details>
                  <summary>Blend functions {'\u25CF'} control points</summary>
                  <table class="table-indent">
                    <tbody>
                      <tr>
                        <td class="datageneral">
                          h00({round2f(blendFunctionIllustrationDataI().uSample)})*p00.x
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h00PointXSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h01({round2f(blendFunctionIllustrationDataI().uSample)})*p01.x
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h01PointXSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h10({round2f(blendFunctionIllustrationDataI().uSample)})*p10.x
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h10PointXSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h11({round2f(blendFunctionIllustrationDataI().uSample)})*p11.x
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h11PointXSample)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <table class="table-indent">
                    <tbody>
                      <tr>
                        <td class="datageneral">
                          h00({round2f(blendFunctionIllustrationDataI().uSample)})*p00.y
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h00PointYSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h01({round2f(blendFunctionIllustrationDataI().uSample)})*p01.y
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h01PointYSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h10({round2f(blendFunctionIllustrationDataI().uSample)})*p10.y
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h10PointYSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h11({round2f(blendFunctionIllustrationDataI().uSample)})*p11.y
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataI().h11PointYSample)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </details>
                <details open>
                  {' '}
                  <summary>Final output</summary>
                  <table class="table-indent">
                    <tbody>
                      <tr class="strong">
                        <td class="math red datageneral">u_i</td>
                        <td class="red datageneral">{round2f(uSampleI())}</td>
                      </tr>
                      <tr class="strong">
                        <td colspan="2" class="red datageneral">
                          Output: {blendFunctionIllustrationDataI().evalAtU?.toString()}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </details>
              </div>
            </details>
            <details>
              <summary>
                Blend calculations at
                <span class="gold strong inline datageneral">
                  u_j = {round2f(blendFunctionIllustrationDataJ().uSample)}
                </span>
              </summary>
              <div>
                <details>
                  <summary>Blend functions</summary>
                  <table class="table-indent">
                    <tbody>
                      <tr>
                        <td class="datageneral">
                          h00({round2f(blendFunctionIllustrationDataJ().uSample)})
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h00Sample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h01({round2f(blendFunctionIllustrationDataJ().uSample)})
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h01Sample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h10({round2f(blendFunctionIllustrationDataJ().uSample)})
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h10Sample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h11({round2f(blendFunctionIllustrationDataJ().uSample)})
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h11Sample)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </details>
                <details>
                  <summary>Blend functions {'\u25CF'} control points</summary>
                  <table class="table-indent">
                    <tbody>
                      <tr>
                        <td class="datageneral">
                          h00({round2f(blendFunctionIllustrationDataJ().uSample)})*p00.x
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h00PointXSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h01({round2f(blendFunctionIllustrationDataJ().uSample)})*p01.x
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h01PointXSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h10({round2f(blendFunctionIllustrationDataJ().uSample)})*p10.x
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h10PointXSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h11({round2f(blendFunctionIllustrationDataJ().uSample)})*p11.x
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h11PointXSample)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <table class="table-indent">
                    <tbody>
                      <tr>
                        <td class="datageneral">
                          h00({round2f(blendFunctionIllustrationDataJ().uSample)})*p00.y
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h00PointYSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h01({round2f(blendFunctionIllustrationDataJ().uSample)})*p01.y
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h01PointYSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h10({round2f(blendFunctionIllustrationDataJ().uSample)})*p10.y
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h10PointYSample)}
                        </td>
                      </tr>
                      <tr>
                        <td class="datageneral">
                          h11({round2f(blendFunctionIllustrationDataJ().uSample)})*p11.y
                        </td>
                        <td class="datageneral">
                          {round2f(blendFunctionIllustrationDataJ().h11PointYSample)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </details>
                <details open>
                  {' '}
                  <summary>Final output</summary>
                  <table class="table-indent">
                    <tbody>
                      <tr class="strong">
                        <td class="math gold datageneral">u_j</td>
                        <td class="gold datageneral">{round2f(uSampleJ())}</td>
                      </tr>
                      <tr class="strong">
                        <td colspan="2" class="gold datageneral">
                          Output: {blendFunctionIllustrationDataJ().evalAtU?.toString()}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </details>
              </div>
            </details>
          </Show>

          <Show when={!useBlendingFunctions()}>
            <details open>
              <summary>X and Y parametric functions from Matrix solve</summary>
              <table class="table-indent">
                <caption class="strong datageneral">
                  Basis {'\u25CF'} control points = coefficients
                </caption>
                <tbody>
                  <tr>
                    <td class="datageneral">x(t)</td>
                    <td class="datageneral">{matrixIllustrationDataI().xPolynomial}</td>
                  </tr>
                  <tr>
                    <td class="datageneral">y(t)</td>
                    <td class="datageneral">{matrixIllustrationDataI().yPolynomial}</td>
                  </tr>
                  <tr class="strong">
                    <td class="math red datageneral">u_i</td>
                    <td class="red datageneral">{round2f(uSampleI())}</td>
                  </tr>
                  <tr class="strong">
                    <td colspan="2" class="red datageneral">
                      Output: {matrixIllustrationDataI().evalAtU?.toString()}
                    </td>
                  </tr>
                  <tr class="strong">
                    <td class="math gold datageneral">u_j</td>
                    <td class="gold datageneral">{round2f(uSampleJ())}</td>
                  </tr>
                  <tr class="strong">
                    <td colspan="2" class="gold datageneral">
                      Output: {matrixIllustrationDataJ().evalAtU?.toString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </details>
          </Show>

          <details>
            <summary>Subdivision</summary>
            <table class="table-indent">
              <tbody>
                <tr>
                  <td class="datageneral">u_j - u_i</td>
                  <td class="datageneral">{round2f(uSampleJ() - uSampleI())}</td>
                </tr>
              </tbody>
            </table>
          </details>
        </div>
      </header>
      <hr class="black-rule" />
      <header class="header">
        <a class="cite" href="https://github.com/smycynek/curvelab">
          https://github.com/smycynek/curvelab
        </a>
        <p class="cite">{version}</p>
      </header>
    </div>
  );
};

export default App;
