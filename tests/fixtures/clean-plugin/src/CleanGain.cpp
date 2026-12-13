#include "plugin.hpp"

struct CleanGain : Module {
	enum ParamId { GAIN_PARAM, PARAMS_LEN };
	enum InputId { IN_INPUT, INPUTS_LEN };
	enum OutputId { OUT_OUTPUT, OUTPUTS_LEN };
	CleanGain() {
		config(PARAMS_LEN, INPUTS_LEN, OUTPUTS_LEN, LIGHTS_LEN);
		configParam(GAIN_PARAM, 0.f, 2.f, 1.f, "Gain", " %", 0.f, 100.f);
		configInput(IN_INPUT, "Input");
		configOutput(OUT_OUTPUT, "Output");
	}
	void process(const ProcessArgs& args) override {
		outputs[OUT_OUTPUT].setVoltage(inputs[IN_INPUT].getVoltage() * params[GAIN_PARAM].getValue());
	}
};

struct CleanGainWidget : ModuleWidget {
	CleanGainWidget(CleanGain* module) {
		setModule(module);
		setPanel(createPanel(asset::plugin(pluginInstance, "res/CleanGain.svg")));
		addParam(createParamCentered<RoundBlackKnob>(Vec(50.f, 80.f), module, CleanGain::GAIN_PARAM));
		addInput(createInputCentered<PJ301MPort>(Vec(50.f, 160.f), module, CleanGain::IN_INPUT));
		addOutput(createOutputCentered<PJ301MPort>(Vec(50.f, 230.f), module, CleanGain::OUT_OUTPUT));
	}
};
