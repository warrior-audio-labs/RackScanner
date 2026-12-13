#include "plugin.hpp"

struct Bad : Module {
	enum ParamId { GOOD_KNOB_PARAM, DEAD_KNOB_PARAM, TEMPO_PARAM, PARAMS_LEN };
	enum InputId { IN_INPUT, INPUTS_LEN };
	enum OutputId { OUT_OUTPUT, OUTPUTS_LEN };
	Bad() {
		config(PARAMS_LEN, INPUTS_LEN, OUTPUTS_LEN, LIGHTS_LEN);
		configParam(GOOD_KNOB_PARAM, 0.f, 1.f, 0.5f, "Good Knob", " %", 0.f, 100.f);
		configParam(DEAD_KNOB_PARAM, 0.f, 1.f, 0.5f, "Dead Knob");
		configParam(TEMPO_PARAM, 30.f, 300.f, 120.f, "Tempo");
		configInput(IN_INPUT, "Input");
		configOutput(OUT_OUTPUT, "Output");
	}
	void process(const ProcessArgs& args) override {
		float g = params[GOOD_KNOB_PARAM].getValue();
		outputs[OUT_OUTPUT].setVoltage(g * 10.f);
	}
};

struct BadRenameField : ui::TextField {
	void onSelectKey(const event::SelectKey& e) override {
		commitRename();
	}
	void commitRename() {}
};

struct BadWidget : ModuleWidget {
	BadWidget(Bad* module) {
		setModule(module);
		setPanel(createPanel(asset::plugin(pluginInstance, "res/Bad.svg")));
		// bottom-first creation: order mismatch vs panel position
		addParam(createParamCentered<RoundBlackKnob>(Vec(40.f, 300.f), module, Bad::TEMPO_PARAM));
		addParam(createParamCentered<RoundBlackKnob>(Vec(40.f, 60.f), module, Bad::GOOD_KNOB_PARAM));
		addParam(createParamCentered<RoundBlackKnob>(Vec(40.f, 60.f), module, Bad::DEAD_KNOB_PARAM));
		addParam(createParamCentered<RoundBlackKnob>(Vec(9999.f, 40.f), module, Bad::GOOD_KNOB_PARAM));
		addInput(createInputCentered<PJ301MPort>(Vec(40.f, 340.f), module, Bad::IN_INPUT));
		addOutput(createOutputCentered<PJ301MPort>(Vec(40.f, 370.f), module, Bad::OUT_OUTPUT));
	}
	void appendContextMenu(Menu* menu) override {
		menu->addChild(createMenuLabel("Rename it:"));
		auto* field = new BadRenameField();
		menu->addChild(field);
	}
};
