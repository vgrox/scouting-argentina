'use strict';

// Each cue describes the selected review sample in the original match analysis.
window.comparisonEvidence = {
  '3857300': {
    context: 'Saudi Arabia’s high line disrupted Argentina’s first passes in behind. Argentina gained access by changing the release angle, but Saudi Arabia protected the cutback and closed the next ball.',
    cue: 'Screen the pass back inside after wide circulation and keep an outlet available for the first forward pass after a regain.',
    samples: [
      ['Defending', '0751ad88-9cbe-4424-8322-cbad542842b4', 'Saudi Arabia recovered centrally and went forward immediately for the equalizer.'],
      ['Defending', '07c658a2-5845-4b8b-b6e7-60206fdcac0d', 'Saudi Arabia switched right and kept the attack alive for the winner.'],
    ],
  },
  '3857289': {
    context: 'Mexico’s compact shape limited access between its lines. Messi’s breakthrough came from outside the box, so the final score overstates how often Argentina opened the block.',
    cue: 'Protect the receiving lane just outside the box as well as the pass in behind.',
    samples: [
      ['Attack', '70e7f361-0036-4d20-a401-2e4afbd31e5a', 'Di María found Messi outside the box for the breakthrough from distance.'],
      ['Attack', '459d3411-945a-436f-b6eb-f7701b89cff7', 'Enzo Fernández used the short corner to receive, turn and finish.'],
    ],
  },
  '3857264': {
    context: 'Poland defended deeper. Argentina kept circulating and found sustained territory, with the right-sided delivery for Mac Allister and a central connection into Álvarez providing different finishes.',
    cue: 'Track the arriving midfielder when the wide player can deliver. Protect the central return pass as the block shifts.',
    samples: [
      ['Attack', '7a106f3b-d45b-4e5a-b272-eab6712a7aa9', 'Molina’s right-sided ball reached the arriving Mac Allister.'],
      ['Attack', '9cd13a7d-13be-4553-a2e1-b4bab349e413', 'Fernández connected centrally with Álvarez for the second goal.'],
    ],
  },
  '3869151': {
    context: 'Australia blocked and cleared enough to stay close. Argentina scored after recycling a cleared free kick and pressing Ryan’s short return. Late Australian recoveries kept the equalizer in play.',
    cue: 'Stay organized after the first clearance and give the goalkeeper a secure second outlet before playing short.',
    samples: [
      ['Defending', 'a7ce988c-2d9b-4d78-8b34-95e4d2774ae0', 'De Paul and Álvarez closed Ryan’s short return, and Álvarez scored.'],
      ['Restarts', '53d825ac-a98d-41ca-b81f-1015dee17376', 'Argentina recycled the cleared free kick before Messi finished.'],
      ['Defending', ['Australia', 155], 'Australia recovered repeatedly before Kuol’s stoppage-time chance.'],
    ],
  },
  '3869321': {
    context: 'Argentina matched the Dutch wing-back structure and used Molina’s run beyond the last line. The Dutch brought on target forwards and equalized through a short free-kick routine after Argentina had led by two.',
    cue: 'Follow the wing-back beyond the first screen. At the other end, disguise the short restart and keep a runner available for the next touch.',
    samples: [
      ['Attack', 'ba0291a6-1cd3-43f0-8394-b91c7cd6d4e2', 'Messi played through the line to Molina’s forward run.'],
      ['Defending', '758f3a76-791e-4a71-8cb4-d776a6bd293d', 'Berghuis crossed to substitute Weghorst, who headed in.'],
      ['Restarts', '1a46edaa-ca09-435a-b841-aa201d1f0e14', 'Koopmeiners played the free kick short along the ground for Weghorst to equalize.'],
    ],
  },
  '3869519': {
    context: 'Croatia had more published possession. Argentina attacked depth after regains and could still create from a wide dribble and cutback once ahead.',
    cue: 'Maintain central cover when Croatia-style circulation commits players ahead of the ball. Cover the cutback after a wide dribbler gets past the first defender.',
    samples: [
      ['Attack', 'dcc38d2c-1610-4362-bb0c-2fd6aa28c5bf', 'Álvarez drove forward through the centre and continued after ricochets.'],
      ['Attack', '60dc7f46-0b61-4198-ae9d-c11c096367dc', 'Messi beat his defender wide and cut back for Álvarez.'],
    ],
  },
  '3869685': {
    context: 'Di María provided a left-sided outlet against France. Argentina’s second goal still began on the right before Mac Allister played across. The late French comeback showed how quickly an unsecured next action could expose Argentina.',
    cue: 'Protect the far-side runner during a switch of attack. After a regain or clearance, play the next action before Argentina resets.',
    samples: [
      ['Attack', 'ef86f4d9-7acd-4ed0-a5ec-9129079e8fbe', 'Argentina broke from the right and Mac Allister played across for Di María.'],
      ['Defending', '03fb2918-e1e7-4ec8-89ff-7bc5531e853d', 'Coman’s tackle preceded Mbappé’s volley for the regulation equalizer.'],
      ['Restarts', ['France', 237], 'Mbappé collected Montiel’s clearance and won the extra-time penalty.'],
    ],
  },
};
