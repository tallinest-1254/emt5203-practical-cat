# 2D Stress and Strain Rosette Analysis

An interactive web app for EMT 5203 Experimental Stress Analysis. It solves a two-dimensional stress state and reduces the readings of rectangular and delta strain rosettes to principal strains and stresses.

**Live app:** add the GitHub Pages link here after deployment

It is plain HTML, CSS and JavaScript. There is nothing to install and nothing to build.

## What it does

|Tab|Purpose|
|-|-|
|Stress|Principal stresses and directions, maximum shear, stresses on any plane, Mohr's circle and rotated stress element. Move the plane with the slider, the number box, or by clicking the circle.|
|Strain Rosette|Strain components, principal strains and directions, and principal stresses from three gauge readings, E and ν.|
|Validation|Four scenarios compared with hand calculations, with the working.|
|Theory and Conventions|Equations 1 to 23, sign conventions, assumptions and differences from the course sources.|

## Files

|File|Content|
|-|-|
|`index.html`|Page structure, theory text and hand calculations|
|`style.css`|Appearance|
|`calc.js`|All formulas, input rules and test cases. Pure functions with no access to the page|
|`plots.js`|Mohr's circles (Plotly) and SVG drawings|
|`app.js`|Connects the inputs to `calc.js` and shows the results|

Plotly.js (basic build, version 4.3.1, MIT licence) is loaded from the jsDelivr CDN. The version is fixed and the browser checks the file against an integrity hash. It is the only external library.

## Run it

Open `index.html` in a browser. An internet connection is needed for the circles. The calculations and SVG drawings work without one.

Run the tests with Node.js:

```
node calc.js
```

## Sign conventions

* Tension is positive, compression negative.
* Positive τxy acts upward on the +x face.
* Angles are counterclockwise from +x. θ is the direction of the plane's **normal**.
* τθ is positive along +y′ on the face whose normal is x′.
* On Mohr's circle τ is positive **downward** and both axes have the same scale. The x face is X = (σx, τxy) and the y face is Y = (σy, −τxy). A plane turned counterclockwise by θ is then a point turned counterclockwise by 2θ.
* Rosette gauges: rectangular a = 0°, b = 45°, c = 90°; delta a = 0°, b = 60°, c = 120°.
* γxy is **engineering** shear strain, twice the tensor shear strain.
* Units: stress in MPa, E and G in GPa, strain in microstrain (με), angles in degrees.

## Assumptions

1. The material is homogeneous, isotropic and linear elastic.
2. Plane stress: σz = τxz = τyz = 0, as on the free surface where gauges are bonded. εz is generally not zero.
3. Strains are small.
4. The three gauges read the strain at one point, at exactly their nominal angles, with no transverse sensitivity.
5. Temperature is constant and loading is slow.

## Equations

### Stress

$$C=\\frac{\\sigma\_x+\\sigma\_y}{2},\\qquad R=\\sqrt{\\left(\\frac{\\sigma\_x-\\sigma\_y}{2}\\right)^2+\\tau\_{xy}^2}$$

$$\\sigma\_{1,2}=C\\pm R,\\qquad \\sigma\_3=0,\\qquad \\tau\_{max}=R$$

$$\\theta\_{p1}=\\tfrac12,\\mathrm{atan2}(2\\tau\_{xy},\\ \\sigma\_x-\\sigma\_y),\\qquad \\theta\_{p2}=\\theta\_{p1}+90^\\circ,\\qquad \\theta\_{s1,s2}=\\theta\_{p1}\\mp45^\\circ$$

$$\\tau\_{abs}=\\frac{\\max(\\sigma\_1,\\sigma\_2,0)-\\min(\\sigma\_1,\\sigma\_2,0)}{2}$$

$$\\sigma\_\\theta=\\frac{\\sigma\_x+\\sigma\_y}{2}+\\frac{\\sigma\_x-\\sigma\_y}{2}\\cos2\\theta+\\tau\_{xy}\\sin2\\theta$$

$$\\tau\_\\theta=-\\frac{\\sigma\_x-\\sigma\_y}{2}\\sin2\\theta+\\tau\_{xy}\\cos2\\theta \\qquad (8)$$

`atan2` keeps the signs of both arguments, so θp1 always belongs to σ1, and σx = σy causes no division by zero. When R = 0 every plane is principal, and the app reports the direction as undefined.

### Rosettes

Each gauge measures

$$\\varepsilon(\\theta)=\\varepsilon\_x\\cos^2\\theta+\\varepsilon\_y\\sin^2\\theta+\\gamma\_{xy}\\sin\\theta\\cos\\theta$$

Rectangular:

$$\\varepsilon\_x=\\varepsilon\_a,\\qquad \\varepsilon\_y=\\varepsilon\_c,\\qquad \\gamma\_{xy}=2\\varepsilon\_b-(\\varepsilon\_a+\\varepsilon\_c)$$

Delta:

$$\\varepsilon\_x=\\varepsilon\_a,\\qquad \\varepsilon\_y=\\frac{2\\varepsilon\_b+2\\varepsilon\_c-\\varepsilon\_a}{3},\\qquad \\gamma\_{xy}=\\frac{2(\\varepsilon\_b-\\varepsilon\_c)}{\\sqrt3}$$

Principal strains:

$$\\varepsilon\_{1,2}=\\frac{\\varepsilon\_x+\\varepsilon\_y}{2}\\pm\\sqrt{\\left(\\frac{\\varepsilon\_x-\\varepsilon\_y}{2}\\right)^2+\\left(\\frac{\\gamma\_{xy}}{2}\\right)^2},\\qquad \\theta\_{p1}=\\tfrac12,\\mathrm{atan2}(\\gamma\_{xy},\\ \\varepsilon\_x-\\varepsilon\_y)$$

### Stress from strain (plane stress)

With E in GPa and strain in με, the factor 10⁻³ gives MPa:

$$\\sigma\_1=\\frac{10^{-3}E}{1-\\nu^2}(\\varepsilon\_1+\\nu\\varepsilon\_2),\\qquad \\sigma\_2=\\frac{10^{-3}E}{1-\\nu^2}(\\varepsilon\_2+\\nu\\varepsilon\_1)$$

$$G=\\frac{E}{2(1+\\nu)},\\qquad \\tau\_{xy}=10^{-3}G\\gamma\_{xy},\\qquad \\varepsilon\_z=-\\frac{\\nu}{1-\\nu}(\\varepsilon\_x+\\varepsilon\_y)$$

## Validation

The app is compared with independent hand calculations. The hand values are fixed numbers, and the code never calculates them. The working for each case is on the Validation tab. A value passes when it agrees within 0.01 (MPa, GPa, με) or 0.05°.

### Case 1: tension, compression and positive shear

Inputs: σx = 100, σy = −20, τxy = 80 MPa, θ = 30°

|Quantity|Hand|App|
|-|-:|-:|
|σ1, σ2 (MPa)|140.00, −60.00|140.0000, −60.0000|
|θp1, θp2 (°)|26.57, −63.43|26.5651, −63.4349|
|τmax in-plane, τabs (MPa)|100.00, 100.00|100.0000, 100.0000|
|σθ, τθ (MPa)|139.28, −11.96|139.2820, −11.9615|

### Case 2: biaxial compression and negative shear

Inputs: σx = −100, σy = −40, τxy = −40 MPa, θ = 45°

|Quantity|Hand|App|
|-|-:|-:|
|σ1, σ2 (MPa)|−20.00, −120.00|−20.0000, −120.0000|
|θp1, θp2 (°)|−63.43, 26.57|−63.4349, 26.5651|
|τmax in-plane, τabs (MPa)|50.00, 60.00|50.0000, 60.0000|
|σθ, τθ (MPa)|−110.00, 30.00|−110.0000, 30.0000|

### Case 3: rectangular rosette on steel

Inputs: εa = 800, εb = 900, εc = 200 με, E = 200 GPa, ν = 0.30

|Quantity|Hand|App|
|-|-:|-:|
|εx, εy, γxy (με)|800.00, 200.00, 800.00|800.0000, 200.0000, 800.0000|
|ε1, ε2 (με)|1000.00, 0.00|1000.0000, 0.0000|
|θp1 (°)|26.57|26.5651|
|σ1, σ2 (MPa)|219.78, 65.93|219.7802, 65.9341|

### Case 4: delta rosette on aluminium

Inputs: εa = 400, εb = 100, εc = −200 με, E = 70 GPa, ν = 0.30

|Quantity|Hand|App|
|-|-:|-:|
|εx, εy, γxy (με)|400.00, −200.00, 346.41|400.0000, −200.0000, 346.4102|
|ε1, ε2 (με)|446.41, −246.41|446.4102, −246.4102|
|θp1 (°)|15.00|15.0000|
|σ1, σ2 (MPa)|28.65, −8.65|28.6529, −8.6529|

The Validation tab lists all 60 compared values. `node calc.js` also runs four course problems (Q1, Q2 and Q4 of the written CAT, and textbook Problem 8.4). These are regression tests only and are not part of the submitted scenarios.

Every calculation is also checked against rules that hold for any input: the stress invariants do not change on rotation, the point for the selected plane lies on the circle, and the principal strains agree with the direct rosette formulas.

## Input rules

* Blank or non-numeric input is rejected with a message under the box.
* E must be greater than 0. ν must satisfy −1 < ν < 0.5.
* Negative ν, readings above 5000 με and stresses above 2000 MPa are allowed with a warning.

