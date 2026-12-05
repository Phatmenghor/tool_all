"""Unit tables for the 28 Unit Conversion Tools. Pure data (no imports) so the catalog generator can read it too.

Every unit is (key, symbol, label, factor, kind). `factor` is a text expression evaluated with exact Decimal maths: numbers, `pi`, and `*` `/` from left to right.
For a normal ("lin") unit the factor is how many BASE units one of it is. For an "inv" unit (fuel use per distance) it is base = factor / value.
Exact definitions are used: 1 in = 0.0254 m, 1 lb = 0.45359237 kg, g = 9.80665 m/s2, 1 US gal = 3.785411784 L, 1 cal = 4.184 J, 1 BTU(IT) = 1055.05585262 J."""

LB = "0.45359237"
FT = "0.3048"
IN = "0.0254"
G = "9.80665"
GAL = "3.785411784"
BTU = "1055.05585262"

U = {}  # slug -> spec

U["length-distance-converter"] = {"default": ("km", "mi"), "example": 42.195, "quantities": {"Length": {"base": "metre (m)", "units": [
    ("nm", "nm", "Nanometre", "1e-9"), ("um", "µm", "Micrometre", "1e-6"), ("mm", "mm", "Millimetre", "0.001"), ("cm", "cm", "Centimetre", "0.01"), ("m", "m", "Metre", "1"),
    ("km", "km", "Kilometre", "1000"), ("in", "in", "Inch", IN), ("ft", "ft", "Foot", FT), ("yd", "yd", "Yard", "0.9144"), ("mi", "mi", "Mile", "1609.344"),
    ("nmi", "nmi", "Nautical mile", "1852"), ("mil", "mil", "Thou (mil)", "0.0000254"), ("fathom", "ftm", "Fathom", "1.8288"), ("furlong", "fur", "Furlong", "201.168"),
    ("angstrom", "Å", "Ångström", "1e-10"), ("au", "au", "Astronomical unit", "149597870700"), ("ly", "ly", "Light year", "9460730472580800")]}}}

U["weight-mass-converter"] = {"default": ("kg", "lb"), "example": 70, "quantities": {"Mass": {"base": "kilogram (kg)", "units": [
    ("ug", "µg", "Microgram", "1e-9"), ("mg", "mg", "Milligram", "1e-6"), ("g", "g", "Gram", "0.001"), ("kg", "kg", "Kilogram", "1"), ("t", "t", "Metric tonne", "1000"),
    ("oz", "oz", "Ounce", LB + "/16"), ("lb", "lb", "Pound", LB), ("st", "st", "Stone", LB + "*14"), ("ton_us", "ton (US)", "Short ton", LB + "*2000"),
    ("ton_uk", "ton (UK)", "Long ton", LB + "*2240"), ("ct", "ct", "Carat", "0.0002"), ("gr", "gr", "Grain", LB + "/7000"), ("ozt", "oz t", "Troy ounce", "0.0311034768")]}}}

U["temperature-converter"] = {"default": ("C", "F"), "example": 100, "kind": "temperature", "quantities": {"Temperature": {"base": "kelvin (K)", "units": [
    ("C", "°C", "Celsius", None), ("F", "°F", "Fahrenheit", None), ("K", "K", "Kelvin", None), ("R", "°R", "Rankine", None), ("Re", "°Ré", "Réaumur", None)]}}}

U["area-converter"] = {"default": ("m2", "ft2"), "example": 100, "nonneg": True, "quantities": {"Area": {"base": "square metre (m²)", "units": [
    ("mm2", "mm²", "Square millimetre", "1e-6"), ("cm2", "cm²", "Square centimetre", "0.0001"), ("m2", "m²", "Square metre", "1"), ("ha", "ha", "Hectare", "10000"),
    ("km2", "km²", "Square kilometre", "1000000"), ("in2", "in²", "Square inch", IN + "*" + IN), ("ft2", "ft²", "Square foot", FT + "*" + FT), ("yd2", "yd²", "Square yard", "0.9144*0.9144"),
    ("ac", "ac", "Acre", "4046.8564224"), ("mi2", "mi²", "Square mile", "1609.344*1609.344")]}}}

U["volume-capacity-converter"] = {"default": ("l", "us_gal"), "example": 10, "nonneg": True, "quantities": {"Volume": {"base": "litre (L)", "units": [
    ("ml", "mL", "Millilitre", "0.001"), ("l", "L", "Litre", "1"), ("m3", "m³", "Cubic metre", "1000"), ("cm3", "cm³", "Cubic centimetre", "0.001"),
    ("us_tsp", "tsp (US)", "US teaspoon", "0.00492892159375"), ("us_tbsp", "tbsp (US)", "US tablespoon", "0.01478676478125"), ("us_floz", "fl oz (US)", "US fluid ounce", "0.0295735295625"),
    ("us_cup", "cup (US)", "US cup", "0.2365882365"), ("us_pt", "pt (US)", "US pint", "0.473176473"), ("us_qt", "qt (US)", "US quart", "0.946352946"), ("us_gal", "gal (US)", "US gallon", GAL),
    ("imp_floz", "fl oz (UK)", "Imperial fluid ounce", "0.0284130625"), ("imp_pt", "pt (UK)", "Imperial pint", "0.56826125"), ("imp_qt", "qt (UK)", "Imperial quart", "1.1365225"),
    ("imp_gal", "gal (UK)", "Imperial gallon", "4.54609"), ("ft3", "ft³", "Cubic foot", "28.316846592"), ("in3", "in³", "Cubic inch", "0.016387064"), ("bbl", "bbl", "Oil barrel (42 US gal)", "158.987294928")]}}}

U["speed-velocity-converter"] = {"default": ("kmh", "mph"), "example": 100, "quantities": {"Speed": {"base": "metre per second (m/s)", "units": [
    ("ms", "m/s", "Metre per second", "1"), ("kmh", "km/h", "Kilometre per hour", "1000/3600"), ("mph", "mph", "Mile per hour", "0.44704"), ("kn", "kn", "Knot", "1852/3600"),
    ("fts", "ft/s", "Foot per second", FT), ("cms", "cm/s", "Centimetre per second", "0.01"), ("mach", "Mach", "Mach (sea level, 15 °C)", "340.29"), ("c", "c", "Speed of light", "299792458")]}}}

U["angle-converter"] = {"default": ("deg", "rad"), "example": 180, "quantities": {"Angle": {"base": "degree (°)", "units": [
    ("deg", "°", "Degree", "1"), ("rad", "rad", "Radian", "180/pi"), ("grad", "gon", "Gradian (gon)", "0.9"), ("arcmin", "′", "Arcminute", "1/60"), ("arcsec", "″", "Arcsecond", "1/3600"),
    ("turn", "turn", "Full turn (revolution)", "360"), ("mrad", "mrad", "Milliradian", "180/pi/1000"), ("mil", "mil", "NATO mil (1/6400 turn)", "360/6400")]}}}

# ------------------------------------------------------------------------------------------------------------ mechanics, physics, engineering
U["pressure-converter"] = {"default": ("bar", "psi"), "example": 2.5, "quantities": {"Pressure": {"base": "pascal (Pa)", "units": [
    ("pa", "Pa", "Pascal", "1"), ("hpa", "hPa", "Hectopascal", "100"), ("kpa", "kPa", "Kilopascal", "1000"), ("mpa", "MPa", "Megapascal", "1000000"), ("gpa", "GPa", "Gigapascal", "1000000000"),
    ("bar", "bar", "Bar", "100000"), ("mbar", "mbar", "Millibar", "100"), ("atm", "atm", "Standard atmosphere", "101325"), ("at", "at", "Technical atmosphere", "98066.5"),
    ("torr", "Torr", "Torr", "101325/760"), ("mmhg", "mmHg", "Millimetre of mercury", "133.322387415"), ("inhg", "inHg", "Inch of mercury", "25.4*133.322387415"),
    ("psi", "psi", "Pound per square inch", LB + "*" + G + "/" + IN + "/" + IN), ("ksi", "ksi", "Kilopound per square inch", "1000*" + LB + "*" + G + "/" + IN + "/" + IN),
    ("mmh2o", "mmH₂O", "Millimetre of water", G), ("inh2o", "inH₂O", "Inch of water (4 °C)", "249.08891")]}}}

U["energy-work-converter"] = {"default": ("kwh", "mj"), "example": 1, "quantities": {"Energy": {"base": "joule (J)", "units": [
    ("j", "J", "Joule", "1"), ("kj", "kJ", "Kilojoule", "1000"), ("mj", "MJ", "Megajoule", "1000000"), ("gj", "GJ", "Gigajoule", "1000000000"), ("cal", "cal", "Calorie (thermochemical)", "4.184"),
    ("kcal", "kcal", "Kilocalorie (food Calorie)", "4184"), ("wh", "Wh", "Watt-hour", "3600"), ("kwh", "kWh", "Kilowatt-hour", "3600000"), ("btu", "BTU", "British thermal unit (IT)", BTU),
    ("therm", "thm", "Therm (US)", BTU + "*100000"), ("ftlb", "ft·lbf", "Foot-pound force", FT + "*" + LB + "*" + G), ("ev", "eV", "Electronvolt", "1.602176634e-19"), ("erg", "erg", "Erg", "1e-7")]}}}

U["power-converter"] = {"default": ("kw", "hp"), "example": 100, "quantities": {"Power": {"base": "watt (W)", "units": [
    ("milliwatt", "mW", "Milliwatt", "0.001"), ("w", "W", "Watt", "1"), ("kw", "kW", "Kilowatt", "1000"), ("megawatt", "MW", "Megawatt", "1000000"), ("gw", "GW", "Gigawatt", "1000000000"),
    ("hp", "hp", "Horsepower (mechanical)", "33000*" + FT + "*" + LB + "*" + G + "/60"), ("hp_metric", "PS", "Horsepower (metric)", "735.49875"), ("btu_h", "BTU/h", "BTU per hour", BTU + "/3600"),
    ("cal_s", "cal/s", "Calorie per second", "4.184"), ("kcal_h", "kcal/h", "Kilocalorie per hour", "4184/3600"), ("ftlb_s", "ft·lbf/s", "Foot-pound per second", FT + "*" + LB + "*" + G),
    ("tr", "TR", "Ton of refrigeration", "12000*" + BTU + "/3600")]}}}

U["force-converter"] = {"default": ("n", "lbf"), "example": 100, "quantities": {"Force": {"base": "newton (N)", "units": [
    ("n", "N", "Newton", "1"), ("kn", "kN", "Kilonewton", "1000"), ("mn", "MN", "Meganewton", "1000000"), ("dyn", "dyn", "Dyne", "1e-5"), ("kgf", "kgf", "Kilogram-force", G),
    ("tf", "tf", "Tonne-force", "9806.65"), ("lbf", "lbf", "Pound-force", LB + "*" + G), ("ozf", "ozf", "Ounce-force", LB + "*" + G + "/16"), ("pdl", "pdl", "Poundal", LB + "*" + FT),
    ("kip", "kip", "Kip (1000 lbf)", "1000*" + LB + "*" + G)]}}}

U["torque-converter"] = {"default": ("nm", "lbfft"), "example": 100, "quantities": {"Torque": {"base": "newton-metre (N·m)", "units": [
    ("nm", "N·m", "Newton-metre", "1"), ("knm", "kN·m", "Kilonewton-metre", "1000"), ("ncm", "N·cm", "Newton-centimetre", "0.01"), ("nmm", "N·mm", "Newton-millimetre", "0.001"),
    ("kgfm", "kgf·m", "Kilogram-force metre", G), ("kgfcm", "kgf·cm", "Kilogram-force centimetre", "0.0980665"), ("lbfft", "lbf·ft", "Pound-force foot", FT + "*" + LB + "*" + G),
    ("lbfin", "lbf·in", "Pound-force inch", IN + "*" + LB + "*" + G), ("ozfin", "ozf·in", "Ounce-force inch", IN + "*" + LB + "*" + G + "/16"), ("dyncm", "dyn·cm", "Dyne-centimetre", "1e-7")]}}}

U["density-converter"] = {"default": ("gcm3", "lbft3"), "example": 1, "nonneg": True, "quantities": {"Density": {"base": "kilogram per cubic metre (kg/m³)", "units": [
    ("kgm3", "kg/m³", "Kilogram per cubic metre", "1"), ("gl", "g/L", "Gram per litre", "1"), ("gml", "g/mL", "Gram per millilitre", "1000"), ("gcm3", "g/cm³", "Gram per cubic centimetre", "1000"),
    ("kgl", "kg/L", "Kilogram per litre", "1000"), ("tm3", "t/m³", "Tonne per cubic metre", "1000"), ("lbft3", "lb/ft³", "Pound per cubic foot", LB + "/" + FT + "/" + FT + "/" + FT),
    ("lbin3", "lb/in³", "Pound per cubic inch", LB + "/" + IN + "/" + IN + "/" + IN), ("lbgal", "lb/gal (US)", "Pound per US gallon", LB + "/0.003785411784"),
    ("lbgal_uk", "lb/gal (UK)", "Pound per UK gallon", LB + "/0.00454609"), ("ozin3", "oz/in³", "Ounce per cubic inch", LB + "/16/" + IN + "/" + IN + "/" + IN)]}}}

U["flow-rate-converter"] = {"default": ("lmin", "usgpm"), "example": 100, "nonneg": True, "quantities": {"Flow rate": {"base": "cubic metre per second (m³/s)", "units": [
    ("m3s", "m³/s", "Cubic metre per second", "1"), ("m3min", "m³/min", "Cubic metre per minute", "1/60"), ("m3h", "m³/h", "Cubic metre per hour", "1/3600"), ("ls", "L/s", "Litre per second", "0.001"),
    ("lmin", "L/min", "Litre per minute", "0.001/60"), ("lh", "L/h", "Litre per hour", "0.001/3600"), ("mls", "mL/s", "Millilitre per second", "0.000001"), ("mlmin", "mL/min", "Millilitre per minute", "0.000001/60"),
    ("usgpm", "gal/min (US)", "US gallon per minute", "0.003785411784/60"), ("usgph", "gal/h (US)", "US gallon per hour", "0.003785411784/3600"), ("impgpm", "gal/min (UK)", "UK gallon per minute", "0.00454609/60"),
    ("ft3s", "ft³/s", "Cubic foot per second", "0.028316846592"), ("cfm", "CFM", "Cubic foot per minute", "0.028316846592/60"), ("bpd", "bbl/day", "Oil barrel per day", "0.158987294928/86400")]}}}

U["frequency-converter"] = {"default": ("mhz", "hz"), "example": 2.4, "quantities": {"Frequency": {"base": "hertz (Hz)", "units": [
    ("millihertz", "mHz", "Millihertz", "0.001"), ("hz", "Hz", "Hertz", "1"), ("khz", "kHz", "Kilohertz", "1000"), ("mhz", "MHz", "Megahertz", "1000000"), ("ghz", "GHz", "Gigahertz", "1000000000"),
    ("thz", "THz", "Terahertz", "1000000000000"), ("rpm", "rpm", "Revolutions per minute", "1/60"), ("rads", "rad/s", "Radians per second", "1/2/pi"), ("degs", "°/s", "Degrees per second", "1/360"),
    ("bpm", "bpm", "Beats per minute", "1/60")]}}}

U["fuel-economy-converter"] = {"default": ("mpg_us", "l100km"), "example": 30, "positive": True, "quantities": {"Fuel economy": {"base": "kilometre per litre (km/L)", "units": [
    ("kml", "km/L", "Kilometres per litre", "1"), ("l100km", "L/100 km", "Litres per 100 kilometres", "100", "inv"), ("mpg_us", "mpg (US)", "Miles per US gallon", "1.609344/" + GAL),
    ("mpg_uk", "mpg (UK)", "Miles per UK gallon", "1.609344/4.54609"), ("mil", "mi/L", "Miles per litre", "1.609344"), ("gal100mi", "gal/100 mi (US)", "US gallons per 100 miles", "100*1.609344/" + GAL, "inv"),
    ("kmgal", "km/gal (US)", "Kilometres per US gallon", "1/" + GAL)]}}}

# ------------------------------------------------------------------------------------------------------------ computing and print
U["data-storage-converter"] = {"default": ("GiB", "GB"), "example": 1, "nonneg": True, "quantities": {"Data size": {"base": "byte (B)", "units": [
    ("bit", "bit", "Bit", "1/8"), ("nibble", "nibble", "Nibble (4 bits)", "0.5"), ("byte", "B", "Byte", "1"),
    ("kB", "kB", "Kilobyte (1,000 B)", "1000"), ("MB", "MB", "Megabyte (10⁶ B)", "1000000"), ("GB", "GB", "Gigabyte (10⁹ B)", "1000000000"), ("TB", "TB", "Terabyte (10¹² B)", "1000000000000"),
    ("PB", "PB", "Petabyte (10¹⁵ B)", "1000000000000000"), ("EB", "EB", "Exabyte (10¹⁸ B)", "1000000000000000000"),
    ("KiB", "KiB", "Kibibyte (1,024 B)", "1024"), ("MiB", "MiB", "Mebibyte (2²⁰ B)", "1048576"), ("GiB", "GiB", "Gibibyte (2³⁰ B)", "1073741824"), ("TiB", "TiB", "Tebibyte (2⁴⁰ B)", "1099511627776"),
    ("PiB", "PiB", "Pebibyte (2⁵⁰ B)", "1125899906842624"), ("EiB", "EiB", "Exbibyte (2⁶⁰ B)", "1152921504606846976"),
    ("kbit", "kbit", "Kilobit", "125"), ("Mbit", "Mbit", "Megabit", "125000"), ("Gbit", "Gbit", "Gigabit", "125000000"), ("Tbit", "Tbit", "Terabit", "125000000000")]}}}

U["data-transfer-rate-converter"] = {"default": ("Mbps", "MBps"), "example": 100, "nonneg": True, "quantities": {"Transfer rate": {"base": "bit per second (bit/s)", "units": [
    ("bps", "bit/s", "Bit per second", "1"), ("kbps", "kbit/s", "Kilobit per second", "1000"), ("Mbps", "Mbit/s", "Megabit per second", "1000000"), ("Gbps", "Gbit/s", "Gigabit per second", "1000000000"),
    ("Tbps", "Tbit/s", "Terabit per second", "1000000000000"), ("Bps", "B/s", "Byte per second", "8"), ("kBps", "kB/s", "Kilobyte per second", "8000"), ("MBps", "MB/s", "Megabyte per second", "8000000"),
    ("GBps", "GB/s", "Gigabyte per second", "8000000000"), ("KiBps", "KiB/s", "Kibibyte per second", "8192"), ("MiBps", "MiB/s", "Mebibyte per second", "8388608"),
    ("GiBps", "GiB/s", "Gibibyte per second", "8589934592")]}}}

U["css-typography-unit-converter"] = {"default": ("px", "rem"), "example": 24, "kind": "css", "quantities": {"CSS length": {"base": "pixel (px)", "units": [
    ("px", "px", "Pixel", None), ("pt", "pt", "Point (1/72 in)", None), ("pc", "pc", "Pica (12 pt)", None), ("in", "in", "Inch (96 px)", None), ("cm", "cm", "Centimetre", None), ("mm", "mm", "Millimetre", None),
    ("q", "Q", "Quarter-millimetre", None), ("em", "em", "em (parent font size)", None), ("rem", "rem", "rem (root font size)", None), ("pct", "%", "Percent of font size", None),
    ("vw", "vw", "1% of viewport width", None), ("vh", "vh", "1% of viewport height", None), ("vmin", "vmin", "1% of the smaller viewport side", None), ("vmax", "vmax", "1% of the larger viewport side", None)]}}}

U["resolution-dpi-ppi-converter"] = {"default": ("px", "in"), "example": 2400, "kind": "resolution", "quantities": {"Print length": {"base": "inch (in)", "units": [
    ("px", "px", "Pixels", None), ("in", "in", "Inches", None), ("cm", "cm", "Centimetres", None), ("mm", "mm", "Millimetres", None), ("pt", "pt", "Points (1/72 in)", None)]}}}

# ------------------------------------------------------------------------------------------------------------ electricity, light, sound, radiation, everyday
U["electrical-unit-converter"] = {"default": ("mA", "A"), "example": 250, "quantities": {
    "Voltage": {"base": "volt (V)", "units": [("uV", "µV", "Microvolt", "1e-6"), ("mV", "mV", "Millivolt", "0.001"), ("V", "V", "Volt", "1"), ("kV", "kV", "Kilovolt", "1000"), ("MV", "MV", "Megavolt", "1000000")]},
    "Current": {"base": "ampere (A)", "units": [("uA", "µA", "Microampere", "1e-6"), ("mA", "mA", "Milliampere", "0.001"), ("A", "A", "Ampere", "1"), ("kA", "kA", "Kiloampere", "1000")]},
    "Resistance": {"base": "ohm (Ω)", "units": [("mohm", "mΩ", "Milliohm", "0.001"), ("ohm", "Ω", "Ohm", "1"), ("kohm", "kΩ", "Kilohm", "1000"), ("Mohm", "MΩ", "Megohm", "1000000"), ("Gohm", "GΩ", "Gigaohm", "1000000000")]},
    "Capacitance": {"base": "farad (F)", "units": [("pF", "pF", "Picofarad", "1e-12"), ("nF", "nF", "Nanofarad", "1e-9"), ("uF", "µF", "Microfarad", "1e-6"), ("mF", "mF", "Millifarad", "0.001"), ("F", "F", "Farad", "1")]},
    "Inductance": {"base": "henry (H)", "units": [("nH", "nH", "Nanohenry", "1e-9"), ("uH", "µH", "Microhenry", "1e-6"), ("mH", "mH", "Millihenry", "0.001"), ("H", "H", "Henry", "1")]},
    "Charge": {"base": "coulomb (C)", "units": [("nC", "nC", "Nanocoulomb", "1e-9"), ("uC", "µC", "Microcoulomb", "1e-6"), ("mC", "mC", "Millicoulomb", "0.001"), ("C", "C", "Coulomb", "1"), ("mAh", "mAh", "Milliampere-hour", "3.6"), ("Ah", "Ah", "Ampere-hour", "3600")]},
    "Conductance": {"base": "siemens (S)", "units": [("uS", "µS", "Microsiemens", "1e-6"), ("mS", "mS", "Millisiemens", "0.001"), ("S", "S", "Siemens", "1"), ("kS", "kS", "Kilosiemens", "1000")]}}}

U["luminance-illuminance-converter"] = {"default": ("fc", "lx"), "example": 50, "quantities": {
    "Illuminance": {"base": "lux (lx)", "units": [("mlx", "mlx", "Millilux", "0.001"), ("lx", "lx", "Lux", "1"), ("klx", "klx", "Kilolux", "1000"), ("fc", "fc", "Foot-candle", "1/0.09290304"), ("ph", "ph", "Phot", "10000")]},
    "Luminance": {"base": "candela per square metre (cd/m²)", "units": [("cdm2", "cd/m²", "Candela per square metre", "1"), ("nit", "nit", "Nit", "1"), ("kcdm2", "kcd/m²", "Kilocandela per square metre", "1000"),
        ("cdft2", "cd/ft²", "Candela per square foot", "1/0.09290304"), ("cdin2", "cd/in²", "Candela per square inch", "1/0.00064516"), ("fl", "fL", "Foot-lambert", "1/0.09290304/pi"),
        ("sb", "sb", "Stilb", "10000"), ("lambert", "L", "Lambert", "10000/pi"), ("asb", "asb", "Apostilb", "1/pi")]}}}

U["sound-decibel-converter"] = {"default": ("spl_to_pa",), "example": 94, "kind": "sound", "quantities": {}}

U["radiation-dose-converter"] = {"default": ("mSv", "mrem"), "example": 5, "nonneg": True, "quantities": {
    "Absorbed dose": {"base": "gray (Gy)", "units": [("nGy", "nGy", "Nanogray", "1e-9"), ("uGy", "µGy", "Microgray", "1e-6"), ("mGy", "mGy", "Milligray", "0.001"), ("Gy", "Gy", "Gray", "1"), ("kGy", "kGy", "Kilogray", "1000"),
        ("rad", "rad", "Rad", "0.01"), ("mrad", "mrad", "Millirad", "0.00001"), ("erg_g", "erg/g", "Erg per gram", "0.0001")]},
    "Equivalent dose": {"base": "sievert (Sv)", "units": [("nSv", "nSv", "Nanosievert", "1e-9"), ("uSv", "µSv", "Microsievert", "1e-6"), ("mSv", "mSv", "Millisievert", "0.001"), ("Sv", "Sv", "Sievert", "1"),
        ("rem", "rem", "Rem", "0.01"), ("mrem", "mrem", "Millirem", "0.00001")]},
    "Activity": {"base": "becquerel (Bq)", "units": [("Bq", "Bq", "Becquerel", "1"), ("kBq", "kBq", "Kilobecquerel", "1000"), ("MBq", "MBq", "Megabecquerel", "1000000"), ("GBq", "GBq", "Gigabecquerel", "1000000000"),
        ("TBq", "TBq", "Terabecquerel", "1000000000000"), ("dpm", "dpm", "Disintegrations per minute", "1/60"), ("nCi", "nCi", "Nanocurie", "37"), ("uCi", "µCi", "Microcurie", "37000"),
        ("mCi", "mCi", "Millicurie", "37000000"), ("Ci", "Ci", "Curie", "37000000000")]},
    "Exposure": {"base": "coulomb per kilogram (C/kg)", "units": [("C_kg", "C/kg", "Coulomb per kilogram", "1"), ("mC_kg", "mC/kg", "Millicoulomb per kilogram", "0.001"), ("R", "R", "Roentgen", "0.000258"), ("mR", "mR", "Milliroentgen", "0.000000258")]},
    "Dose rate": {"base": "sievert per hour (Sv/h)", "units": [("uSv_h", "µSv/h", "Microsievert per hour", "1e-6"), ("mSv_h", "mSv/h", "Millisievert per hour", "0.001"), ("Sv_h", "Sv/h", "Sievert per hour", "1"),
        ("mrem_h", "mrem/h", "Millirem per hour", "0.00001"), ("rem_h", "rem/h", "Rem per hour", "0.01"), ("uSv_y", "µSv/year", "Microsievert per year", "1e-6/8766"), ("mSv_y", "mSv/year", "Millisievert per year", "0.001/8766")]}}}

INGREDIENTS = {"water": ("Water", "236.588236500"), "milk": ("Milk", "244"), "flour": ("All-purpose flour", "125"), "sugar": ("Granulated sugar", "200"), "brown_sugar": ("Brown sugar (packed)", "213"),
               "powdered_sugar": ("Powdered sugar", "120"), "butter": ("Butter", "227"), "oil": ("Cooking oil", "218"), "honey": ("Honey", "340"), "rice": ("Uncooked rice", "185"),
               "salt": ("Table salt", "288"), "oats": ("Rolled oats", "90"), "cocoa": ("Cocoa powder", "85")}
GAS_MARKS = [("0.25", 110), ("0.5", 120), ("1", 140), ("2", 150), ("3", 170), ("4", 180), ("5", 190), ("6", 200), ("7", 220), ("8", 230), ("9", 240)]

U["cooking-measurement-converter"] = {"default": ("us_cup", "ml"), "example": 2, "nonneg": True, "quantities": {
    "Volume": {"base": "litre (L)", "units": [("us_tsp", "tsp", "Teaspoon (US)", "0.00492892159375"), ("us_tbsp", "tbsp", "Tablespoon (US)", "0.01478676478125"), ("us_floz", "fl oz", "Fluid ounce (US)", "0.0295735295625"),
        ("us_cup", "cup", "Cup (US)", "0.2365882365"), ("us_pt", "pt", "Pint (US)", "0.473176473"), ("us_qt", "qt", "Quart (US)", "0.946352946"), ("us_gal", "gal", "Gallon (US)", GAL),
        ("metric_cup", "cup (metric)", "Metric cup (250 mL)", "0.25"), ("ml", "mL", "Millilitre", "0.001"), ("cl", "cL", "Centilitre", "0.01"), ("dl", "dL", "Decilitre", "0.1"), ("l", "L", "Litre", "1")]},
    "Weight": {"base": "kilogram (kg)", "units": [("mg", "mg", "Milligram", "1e-6"), ("g", "g", "Gram", "0.001"), ("kg", "kg", "Kilogram", "1"), ("oz", "oz", "Ounce", LB + "/16"), ("lb", "lb", "Pound", LB)]},
    "Oven temperature": {"base": "°C", "units": [("oven_c", "°C", "Degrees Celsius", None), ("oven_f", "°F", "Degrees Fahrenheit", None), ("gas_mark", "Gas mark", "Gas mark", None)]}}}

# clothing and shoes, paper sizes: tables live in unit_everyday (they are not simple factors). Option lists for the catalog:
U["clothing-shoe-size-converter"] = {"kind": "sizes", "default": ("US", "EU"), "example": 9, "quantities": {}}
CLOTHING_TYPES = [("mens-shoes", "Men's shoes"), ("womens-shoes", "Women's shoes"), ("womens-clothing", "Women's clothing (dresses, tops)"), ("mens-tops", "Men's tops and jackets")]
CLOTHING_SYSTEMS = [("US", "US"), ("UK", "UK"), ("EU", "EU"), ("CM", "Foot length (cm)"), ("LETTER", "Letter size (XS to XXL)")]

PAPER = {"a0": ("A0", 841, 1189), "a1": ("A1", 594, 841), "a2": ("A2", 420, 594), "a3": ("A3", 297, 420), "a4": ("A4", 210, 297), "a5": ("A5", 148, 210), "a6": ("A6", 105, 148), "a7": ("A7", 74, 105),
         "a8": ("A8", 52, 74), "a9": ("A9", 37, 52), "a10": ("A10", 26, 37), "b0": ("B0", 1000, 1414), "b1": ("B1", 707, 1000), "b2": ("B2", 500, 707), "b3": ("B3", 353, 500), "b4": ("B4", 250, 353),
         "b5": ("B5", 176, 250), "b6": ("B6", 125, 176), "c4": ("C4 envelope", 229, 324), "c5": ("C5 envelope", 162, 229), "c6": ("C6 envelope", 114, 162), "dl": ("DL envelope", 110, 220),
         "letter": ("US Letter", "215.9", "279.4"), "legal": ("US Legal", "215.9", "355.6"), "tabloid": ("Tabloid / Ledger", "279.4", "431.8"), "executive": ("Executive", "184.15", "266.7"),
         "statement": ("Statement / Half Letter", "139.7", "215.9"), "junior_legal": ("Junior Legal", "127", "203.2"), "folio": ("Folio", "210", "330"), "cambodia_a4_book": ("A4", 210, 297)}
PAPER.pop("cambodia_a4_book")
PAPER_UNITS = [("mm", "Millimetres"), ("cm", "Centimetres"), ("in", "Inches"), ("pt", "Points (1/72 in)"), ("px", "Pixels (at your DPI)")]

U["metric-si-prefix-converter"] = {"default": ("kilo", "base"), "example": 2.5, "quantities": {"SI prefix": {"base": "no prefix (×1)", "units": [
    ("yotta", "Y", "yotta (10²⁴)", "1e24"), ("zetta", "Z", "zetta (10²¹)", "1e21"), ("exa", "E", "exa (10¹⁸)", "1e18"), ("peta", "P", "peta (10¹⁵)", "1e15"), ("tera", "T", "tera (10¹²)", "1e12"),
    ("giga", "G", "giga (10⁹)", "1e9"), ("mega", "M", "mega (10⁶)", "1e6"), ("kilo", "k", "kilo (10³)", "1e3"), ("hecto", "h", "hecto (10²)", "1e2"), ("deca", "da", "deca (10¹)", "10"),
    ("base", "", "no prefix (10⁰)", "1"), ("deci", "d", "deci (10⁻¹)", "1e-1"), ("centi", "c", "centi (10⁻²)", "1e-2"), ("milli", "m", "milli (10⁻³)", "1e-3"), ("micro", "µ", "micro (10⁻⁶)", "1e-6"),
    ("nano", "n", "nano (10⁻⁹)", "1e-9"), ("pico", "p", "pico (10⁻¹²)", "1e-12"), ("femto", "f", "femto (10⁻¹⁵)", "1e-15"), ("atto", "a", "atto (10⁻¹⁸)", "1e-18"), ("zepto", "z", "zepto (10⁻²¹)", "1e-21"),
    ("yocto", "y", "yocto (10⁻²⁴)", "1e-24")]}}}

SOUND_MODES = [("spl_to_pa", "Sound level (dB SPL) to pressure (Pa)"), ("pa_to_spl", "Pressure (Pa) to sound level (dB SPL)"), ("spl_to_intensity", "Sound level (dB) to intensity (W/m²)"),
               ("intensity_to_spl", "Intensity (W/m²) to sound level (dB)"), ("db_to_power", "Decibels to power ratio"), ("power_to_db", "Power ratio to decibels"),
               ("db_to_voltage", "Decibels to voltage (amplitude) ratio"), ("voltage_to_db", "Voltage (amplitude) ratio to decibels"), ("dbm_to_mw", "dBm to milliwatts (mW)"), ("mw_to_dbm", "Milliwatts (mW) to dBm"),
               ("dbm_to_dbw", "dBm to dBW"), ("dbw_to_dbm", "dBW to dBm")]
SOUND_LEVELS = [(0, "the quietest sound a young person can hear"), (20, "a whisper far away"), (30, "a quiet library"), (40, "a quiet room at night"), (50, "light rain"), (60, "normal conversation"),
                (70, "a busy restaurant or vacuum cleaner"), (80, "heavy city traffic"), (90, "a motorbike or lawn mower"), (100, "a nightclub or chainsaw"), (110, "a rock concert"), (120, "a siren nearby (pain threshold)"),
                (140, "a jet engine at close range")]

U["paper-size-converter"] = {"kind": "paper", "default": ("a4", "letter"), "example": 1, "quantities": {}}

ALL_SLUGS = list(U.keys())
